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
              while [[ "$1" != env ]]; do shift; done
              shift 2
              exec env APP_DIR="$DEPLOY_TEST_APP" "$@"
            elif [[ "$*" == *"rev-parse HEAD"* ]]; then echo test-commit
            else echo "Unexpected sudo call" >&2; exit 1
            fi
          `,
          git: `
            echo "git $*" >> "$DEPLOY_TEST_TRACE"
            case "$*" in
              "branch --show-current") echo main ;;
              "status --porcelain=v1 --untracked-files=all")
                if [[ "$DEPLOY_TEST_CASE" == dirty || "$DEPLOY_TEST_CASE" == preserve-* ]]; then
                  echo " M public/website-published.json"
                  echo " M archive/pocketbase-legacy/pocketbase-config.json"
                fi
                if [[ "$DEPLOY_TEST_CASE" == preserve-unexpected ]]; then echo " M server.ts"; fi
                ;;
              "status --short") echo " M public/website-published.json" ;;
              "rev-parse HEAD"|"rev-parse origin/main") echo test-commit ;;
              "rev-parse --absolute-git-dir") echo "$DEPLOY_TEST_APP/.git" ;;
              "fetch --prune origin main"|"merge --ff-only test-commit"|"merge-base --is-ancestor HEAD test-commit") exit 0 ;;
              "diff --quiet HEAD test-commit -- "*)
                if [[ "$DEPLOY_TEST_CASE" == preserve-conflict ]]; then exit 1; fi ;;
              "diff --binary -- "*) echo "test backup patch" ;;
              *) exit 1 ;;
            esac
          `,
          npm: `
            echo "npm $*" >> "$DEPLOY_TEST_TRACE"
            if [[ "$DEPLOY_TEST_CASE" == build-fail && "$*" == "run build:staging" ]]; then exit 1; fi
            if [[ "$DEPLOY_TEST_CASE" == preserve-mutated && "$*" == "run build:staging" ]]; then
              echo '{"changed":true}' > "$DEPLOY_TEST_APP/public/website-published.json"
            fi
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
        const runtimeFiles = ['public/website-published.json', 'archive/pocketbase-legacy/pocketbase-config.json'];
        for (const scenario of ['success', 'dirty', 'build-fail', 'wrong-target',
          'preserve-success', 'preserve-conflict', 'preserve-unexpected', 'preserve-mutated']) {
          fs.writeFileSync(trace, '');
          for (const file of runtimeFiles) {
            const target = path.join(app, file);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, '{"local":"preserve-me"}\n');
          }
          const preserveArgs = scenario.startsWith('preserve-') ? ['--preserve-local-runtime'] : [];
          const result = spawnSync(bash, ['-c',
            'cd "$DEPLOY_TEST_BIN"; export PATH="$PWD:$PATH"; exec bash "$@"', '--', bashScript, ...args, ...preserveArgs], {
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
          const succeeded = scenario === 'success' || scenario === 'preserve-success';
          expect(result.status, result.stderr).toBe(succeeded ? 0 : 1);
          if (succeeded) {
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
          if (scenario === 'preserve-conflict') {
            expect(result.stderr).toContain('Upstream touches a preserved runtime file');
            expect(calls).not.toContain('git merge --ff-only');
            expect(calls).not.toContain('npm ci');
          }
          if (scenario.startsWith('preserve-') && scenario !== 'preserve-unexpected') {
            const backupPath = result.stdout.match(/Private runtime backup: (.+)/)?.[1]?.trim();
            expect(backupPath).toBeDefined();
            for (const file of runtimeFiles) {
              const normalizedBackup = backupPath!.replace(/^\/([a-z])\//i, '$1:/');
              expect(fs.readFileSync(path.join(normalizedBackup, file), 'utf8')).toBe('{"local":"preserve-me"}\n');
              if (scenario !== 'preserve-mutated') {
                expect(fs.readFileSync(path.join(app, file), 'utf8')).toBe('{"local":"preserve-me"}\n');
              }
            }
          }
        }
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    }, 60_000);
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
