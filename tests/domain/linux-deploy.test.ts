import fs from 'fs';
import path from 'path';
import os from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const scriptPath = path.join(process.cwd(), 'deploy-linux.ps1');
const guidePath = path.join(process.cwd(), 'docs', 'panduan-deploy-vps.md');

describe('Deploy Linux melalui SSH', () => {
  const script = fs.readFileSync(scriptPath, 'utf8');
  const guide = fs.readFileSync(guidePath, 'utf8');

  it.skipIf(process.platform !== 'win32')('mengirim payload Bash LF dari checkout LF maupun CRLF di Windows PowerShell', () => {
    const output = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `
      $ErrorActionPreference = 'Stop'
      $source = [IO.File]::ReadAllText('${scriptPath.replace(/'/g, "''")}')
      foreach ($ending in @("\`n", "\`r\`n")) {
        $checkout = $source.Replace("\`r\`n", "\`n").Replace("\`n", $ending)
        $tokens = $null
        $errors = $null
        $ast = [Management.Automation.Language.Parser]::ParseInput($checkout, [ref]$tokens, [ref]$errors)
        if ($errors.Count) { throw 'PowerShell parse failed' }
        $assignments = $ast.EndBlock.Statements | Where-Object {
          $_ -is [Management.Automation.Language.AssignmentStatementAst] -and
          $_.Left.Extent.Text -in @('$remoteScriptTemplate', '$encodedRemoteScript')
        }
        foreach ($assignment in $assignments) {
          . ([scriptblock]::Create($assignment.Extent.Text))
        }
        $decoded = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($encodedRemoteScript))
        if ($decoded.Contains("\`r")) { throw 'Bash payload contains CR' }
        if (-not $decoded.Contains("set -Eeuo pipefail\`n")) { throw 'Missing Bash strict mode' }
        if (-not $decoded.Contains("\`nAPP_SCRIPT\`n")) { throw 'Broken Bash heredoc' }
      }
      Write-Output 'BASH_LF_OK'
    `], { encoding: 'utf8' });
    expect(output.trim()).toBe('BASH_LF_OK');
  });

  describe('Deploy langsung dari Bash VPS Linux', () => {
    const bash = process.platform === 'win32' ? 'C:\\Program Files\\Git\\bin\\bash.exe' : 'bash';
    const bashScript = path.join(process.cwd(), 'deploy-linux.sh').replace(/\\/g, '/');
    const args = ['--env', 'staging', '--domain', 'erp.remediams.com',
      '--expected-project', 'ams-integrated-system-2b9e2', '--expected-database', '(default)'];

    it('memvalidasi sintaks dan menolak argumen berbahaya sebelum mengakses VPS', () => {
      execFileSync(bash, ['-n', bashScript]);
      for (const invalid of [
        [],
        [...args, '--env', 'unknown'],
        [...args, '--domain', 'https://erp.remediams.com'],
        [...args, '--service', 'nginx'],
        [...args, '--service', 'ams;reboot'],
        [...args, '--unknown']
      ]) {
        const result = spawnSync(bash, [bashScript, ...invalid], { encoding: 'utf8' });
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('ERROR:');
      }
    });

    it('hanya melaporkan sukses setelah build dan health valid; menahan checkout kotor, build gagal, dan target salah', () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ams-linux-deploy-'));
      try {
        const bin = path.join(root, 'bin');
        const app = path.join(root, 'app');
        const trace = path.join(root, 'trace');
        fs.mkdirSync(bin);
        fs.mkdirSync(app);
        fs.mkdirSync(path.join(app, '.git'));
        fs.writeFileSync(path.join(app, '.env.staging'), '');
        const mocks: Record<string, string> = {
          sudo: `
            echo "sudo $*" >> "$DEPLOY_TEST_TRACE"
            if [[ "$*" == *"systemctl show"*"--property=User"* ]]; then echo ams
            elif [[ "$*" == *"systemctl show"*"--property=LoadState"* ]]; then echo loaded
            elif [[ "$*" == *"systemctl cat"* || "$*" == *"systemctl restart"* ]]; then exit 0
            elif [[ "$*" == *" env "* ]]; then
              exec env APP_DIR="$DEPLOY_TEST_APP" DEPLOYMENT_ENV=staging bash
            elif [[ "$*" == *"rev-parse HEAD"* ]]; then echo test-commit
            else echo "Unexpected sudo call" >&2; exit 1
            fi
          `,
          git: `
            echo "git $*" >> "$DEPLOY_TEST_TRACE"
            case "$*" in
              "branch --show-current") echo main ;;
              "status --porcelain") [[ "$DEPLOY_TEST_CASE" != dirty ]] || echo " M public/website-published.json"; exit 0 ;;
              "status --short") echo " M public/website-published.json" ;;
              "rev-parse HEAD"|"rev-parse origin/main") echo test-commit ;;
              "fetch --prune origin main"|"pull --ff-only origin main") exit 0 ;;
              *) exit 1 ;;
            esac
          `,
          npm: `
            echo "npm $*" >> "$DEPLOY_TEST_TRACE"
            if [[ "$DEPLOY_TEST_CASE" == build-fail && "$*" == "run build:staging" ]]; then exit 1; fi
          `,
          curl: `
            if [[ "$DEPLOY_TEST_CASE" == wrong-target ]]; then
              echo '{"status":"aktif","deploymentEnv":"production"}'
            elif [[ "$*" == *"/api/health"* ]]; then
              echo '{"status":"aktif","deploymentEnv":"staging","firebaseProjectId":"ams-integrated-system-2b9e2","firebaseVpsValidation":{"readyForStableConnection":true}}'
            else
              echo '{"firebase":{"projectId":"ams-integrated-system-2b9e2","firestoreDatabaseId":"(default)"},"firebaseAdmin":{"projectId":"ams-integrated-system-2b9e2","databaseId":"(default)","connected":true}}'
            fi
          `,
          sleep: 'exit 0'
        };
        for (const [name, content] of Object.entries(mocks)) {
          fs.writeFileSync(path.join(bin, name), `#!/usr/bin/env bash\nset -euo pipefail\n${content}\n`, { mode: 0o755 });
        }
        for (const scenario of ['success', 'dirty', 'build-fail', 'wrong-target']) {
          fs.writeFileSync(trace, '');
          const result = spawnSync(bash, ['-c',
            'cd "$DEPLOY_TEST_BIN"; export PATH="$PWD:$PATH"; exec bash "$@"', '--', bashScript, ...args], {
            encoding: 'utf8',
            input: 'DEPLOY\n',
            env: {
              ...process.env,
              DEPLOY_TEST_BIN: bin.replace(/\\/g, '/'),
              DEPLOY_TEST_APP: app.replace(/\\/g, '/'),
              DEPLOY_TEST_TRACE: trace.replace(/\\/g, '/'),
              DEPLOY_TEST_CASE: scenario
            }
          });
          const calls = fs.readFileSync(trace, 'utf8');
          expect(result.status, result.stderr).toBe(scenario === 'success' ? 0 : 1);
          if (scenario === 'success') {
            expect(result.stdout).toContain('DEPLOY_STAGING_OK: test-commit');
            expect(calls).toContain('npm run build:staging');
            expect(calls).toContain('systemctl restart ams');
          } else {
            expect(result.stdout).not.toContain('DEPLOY_STAGING_OK');
            if (scenario !== 'wrong-target') expect(calls).not.toContain('systemctl restart');
            if (scenario === 'dirty') {
              expect(calls).not.toContain('git fetch');
              expect(calls).not.toContain('npm ci');
            }
          }
        }
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    }, 30_000);
  });

  it('menyediakan deploy terkonfirmasi dan dry-run tanpa operasi VPS', () => {
    expect(script).toContain('[CmdletBinding(SupportsShouldProcess = $true');
    expect(script).toContain('StrictHostKeyChecking=yes');
    expect(script).toContain('BatchMode=yes');
    expect(script).toContain('if (-not $PSCmdlet.ShouldProcess(');
    expect(guide).toContain('.\\deploy-linux.ps1');
    expect(guide).toContain('-WhatIf');
  });

  it('hanya mengupdate branch fast-forward yang bersih dan menguji mode target', () => {
    expect(script).toContain('git status --porcelain');
    expect(script).toContain('git fetch --prune "$REMOTE_NAME" "$BRANCH"');
    expect(script).toContain('git pull --ff-only "$REMOTE_NAME" "$BRANCH"');
    expect(script).toContain('npm ci');
    expect(script).toContain('npm run lint');
    expect(script).toContain('npm test -- --mode "$DEPLOYMENT_ENV"');
    expect(script).toContain('npm run "build:$DEPLOYMENT_ENV"');
    expect(script).not.toMatch(/git\s+(?:reset|clean)\b/);
    expect(script).not.toMatch(/--force|-Force|force-push/i);
  });

  it('memvalidasi target Firebase dan membatasi restart pada satu unit systemd', () => {
    expect(script).toContain('systemctl restart "$SERVICE_NAME"');
    expect(script.match(/systemctl restart/g)).toHaveLength(1);
    expect(script).toContain("[ValidatePattern('^ams(?:-[A-Za-z0-9_.-]+)?(?:\\.service)?$')]");
    expect(script).toContain('[ValidatePattern(\'^ams$\')]');
    expect(script).toContain('[ValidatePattern(\'^/opt/ams/app$\')]');
    expect(script).toContain('if [[ "$service_user" != "$APP_USER" ]]; then');
    expect(script).toContain('readyForStableConnection === true');
    expect(script).toContain('admin?.connected === true');
    expect(script).toContain('EXPECTED_DATABASE_ID');
    expect(script).not.toMatch(/\b(?:ufw\s+(?:allow|enable)|nginx\s+-t|systemctl\s+(?:restart|stop)\s+(?:nginx|caddy))/i);
    expect(script).not.toMatch(/systemctl\s+(?:restart|stop)\s+(?!"\$SERVICE_NAME")/);
  });
});
