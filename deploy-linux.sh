#!/usr/bin/env bash
set -Eeuo pipefail

usage() {
  cat <<'HELP'
Usage: bash deploy-linux.sh --env staging|production --domain DOMAIN \
  --expected-project PROJECT_ID --expected-database DATABASE_ID [--service ams] \
  [--preserve-local-runtime]

Run on the Linux VPS as an operator with noninteractive sudo access for AMS.
Updates a clean /opt/ams/app checkout on main, tests/builds, restarts only AMS,
and verifies local and public health. Does not provision or modify the proxy.
--preserve-local-runtime permits only unstaged modifications to the CMS snapshot
and archived PocketBase config, with a private backup and upstream conflict checks.
HELP
}

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

DEPLOYMENT_ENV=
DOMAIN=
EXPECTED_PROJECT_ID=
EXPECTED_DATABASE_ID=
SERVICE_NAME=ams
APP_DIR=/opt/ams/app
APP_USER=ams
APP_PORT=3000
PRESERVE_LOCAL_RUNTIME=false

while (( $# )); do
  case "$1" in
    --help|-h) usage; exit 0 ;;
    --preserve-local-runtime) PRESERVE_LOCAL_RUNTIME=true; shift ;;
    --env|--domain|--expected-project|--expected-database|--service)
      (( $# >= 2 )) || fail "Missing value for $1"
      [[ -n "$2" && "$2" != --* ]] || fail "Missing value for $1"
      case "$1" in
        --env) DEPLOYMENT_ENV=$2 ;;
        --domain) DOMAIN=$2 ;;
        --expected-project) EXPECTED_PROJECT_ID=$2 ;;
        --expected-database) EXPECTED_DATABASE_ID=$2 ;;
        --service) SERVICE_NAME=$2 ;;
      esac
      shift 2
      ;;
    *) fail "Unknown argument: $1 (use --help)" ;;
  esac
done

[[ "$DEPLOYMENT_ENV" =~ ^(staging|production)$ ]] || fail "--env must be staging or production"
[[ "$DOMAIN" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$ ]] || fail "Invalid --domain (hostname only, without https://)"
[[ "$EXPECTED_PROJECT_ID" =~ ^[A-Za-z0-9-]+$ ]] || fail "Invalid or missing --expected-project"
[[ "$EXPECTED_DATABASE_ID" =~ ^[A-Za-z0-9._\(\)-]+$ ]] || fail "Invalid or missing --expected-database"
[[ "$SERVICE_NAME" =~ ^ams(-[A-Za-z0-9_.-]+)?(\.service)?$ ]] || fail "Only an AMS service may be targeted"

trap 'printf "Deployment failed at line %s. No automatic rollback was performed; check AMS before retrying.\n" "$LINENO" >&2' ERR

for command_name in sudo git node npm curl; do
  command -v "$command_name" >/dev/null 2>&1 || fail "Required command is missing: $command_name"
done

sudo -n systemctl cat "$SERVICE_NAME" >/dev/null
service_user="$(sudo -n systemctl show "$SERVICE_NAME" --property=User --value)"
[[ "$service_user" == "$APP_USER" ]] || fail "Service $SERVICE_NAME must run as $APP_USER, found $service_user"
loaded_state="$(sudo -n systemctl show "$SERVICE_NAME" --property=LoadState --value)"
[[ "$loaded_state" == loaded ]] || fail "Systemd unit is not loaded: $SERVICE_NAME"

printf 'Target: https://%s, environment=%s, service=%s, Firebase=%s/%s\n' \
  "$DOMAIN" "$DEPLOYMENT_ENV" "$SERVICE_NAME" "$EXPECTED_PROJECT_ID" "$EXPECTED_DATABASE_ID"
read -r -p 'Deploy origin/main and restart only this AMS service? Type DEPLOY: ' confirmation
[[ "$confirmation" == DEPLOY ]] || fail "Deployment cancelled"

sudo -n -u "$APP_USER" -- env APP_DIR="$APP_DIR" DEPLOYMENT_ENV="$DEPLOYMENT_ENV" \
  PRESERVE_LOCAL_RUNTIME="$PRESERVE_LOCAL_RUNTIME" bash <<'APP_SCRIPT'
set -Eeuo pipefail
cd "$APP_DIR"
test -d .git || { echo "AppDir is not a Git checkout." >&2; exit 1; }
test -r ".env.$DEPLOYMENT_ENV" || { echo "Missing or unreadable environment file." >&2; exit 1; }
node -e 'if (Number(process.versions.node.split(".")[0]) < 22) process.exit(1)' || {
  echo "Node.js 22 or newer is required." >&2
  exit 1
}
[[ "$(git branch --show-current)" == main ]] || {
  echo "Expected branch main; refusing deployment." >&2
  exit 1
}
preserved_paths=()
backup_dir=
status="$(git status --porcelain=v1 --untracked-files=all)"
if [[ -n "$status" ]]; then
  if [[ "$PRESERVE_LOCAL_RUNTIME" != true ]]; then
    echo "Checkout has local changes; preserve and reconcile them before deploying." >&2
    git status --short
    exit 1
  fi
  while IFS= read -r entry; do
    case "$entry" in
      " M archive/pocketbase-legacy/pocketbase-config.json"|" M public/website-published.json")
        preserved_paths+=("${entry:3}")
        ;;
      *) echo "Unexpected local change; refusing deployment: $entry" >&2; exit 1 ;;
    esac
  done <<< "$status"
  previous_umask="$(umask)"
  umask 077
  backup_root="$(git rev-parse --absolute-git-dir)/ams-deploy-backups"
  mkdir -p "$backup_root"
  chmod 700 "$backup_root"
  backup_dir="$(mktemp -d "$backup_root/runtime-XXXXXXXX")"
  for file in "${preserved_paths[@]}"; do
    [[ -f "$file" && ! -L "$file" ]] || { echo "Expected regular file: $file" >&2; exit 1; }
    node -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))' "$file"
    mkdir -p "$backup_dir/$(dirname "$file")"
    cp -- "$file" "$backup_dir/$file"
    cmp -- "$file" "$backup_dir/$file"
  done
  sha256sum -- "${preserved_paths[@]}" > "$backup_dir/SHA256SUMS"
  (cd "$backup_dir" && sha256sum -c SHA256SUMS >/dev/null)
  git diff --binary -- "${preserved_paths[@]}" > "$backup_dir/local.patch"
  umask "$previous_umask"
  printf 'Private runtime backup: %s\n' "$backup_dir"
fi
git fetch --prune origin main
target_commit="$(git rev-parse origin/main)"
git merge-base --is-ancestor HEAD "$target_commit" || {
  echo "Local commits diverge from origin/main; refusing deployment." >&2
  exit 1
}
if (( ${#preserved_paths[@]} )); then
  git diff --quiet HEAD "$target_commit" -- "${preserved_paths[@]}" || {
    echo "Upstream touches a preserved runtime file; reconcile manually. Backup retained." >&2
    exit 1
  }
  sha256sum -c "$backup_dir/SHA256SUMS" >/dev/null
fi
git merge --ff-only "$target_commit"
[[ "$(git rev-parse HEAD)" == "$target_commit" ]] || {
  echo "HEAD differs from the verified target commit." >&2
  exit 1
}
npm ci
npm run lint
npm test -- --mode "$DEPLOYMENT_ENV"
npm run "build:$DEPLOYMENT_ENV"
if (( ${#preserved_paths[@]} )); then
  sha256sum -c "$backup_dir/SHA256SUMS" >/dev/null || {
    echo "Runtime files changed during deployment; refusing restart. Backup retained." >&2
    exit 1
  }
fi
APP_SCRIPT

sudo -n systemctl restart "$SERVICE_NAME"

check_target() {
  local base_url=$1
  curl -fsS --max-time 10 "$base_url/api/health" |
    EXPECTED_DEPLOYMENT_ENV="$DEPLOYMENT_ENV" EXPECTED_PROJECT_ID="$EXPECTED_PROJECT_ID" node -e '
      let raw = "";
      process.stdin.on("data", chunk => raw += chunk);
      process.stdin.on("end", () => {
        try {
          const h = JSON.parse(raw);
          const valid = h.status === "aktif" &&
            h.deploymentEnv === process.env.EXPECTED_DEPLOYMENT_ENV &&
            h.firebaseProjectId === process.env.EXPECTED_PROJECT_ID &&
            h.firebaseVpsValidation?.readyForStableConnection === true;
          if (!valid) console.error("Unexpected health target or Firebase not ready.");
          process.exit(valid ? 0 : 1);
        } catch { console.error("Invalid health JSON."); process.exit(1); }
      });
    ' || return 1
  curl -fsS --max-time 10 "$base_url/api/system/db-config" |
    EXPECTED_PROJECT_ID="$EXPECTED_PROJECT_ID" EXPECTED_DATABASE_ID="$EXPECTED_DATABASE_ID" node -e '
      let raw = "";
      process.stdin.on("data", chunk => raw += chunk);
      process.stdin.on("end", () => {
        try {
          const config = JSON.parse(raw);
          const client = config.firebase;
          const admin = config.firebaseAdmin;
          const valid = client?.projectId === process.env.EXPECTED_PROJECT_ID &&
            client?.firestoreDatabaseId === process.env.EXPECTED_DATABASE_ID &&
            admin?.projectId === process.env.EXPECTED_PROJECT_ID &&
            admin?.databaseId === process.env.EXPECTED_DATABASE_ID &&
            admin?.connected === true;
          if (!valid) console.error("Unexpected Firebase project/database or Admin not connected.");
          process.exit(valid ? 0 : 1);
        } catch { console.error("Invalid database config JSON."); process.exit(1); }
      });
    '
}

for target in "http://127.0.0.1:$APP_PORT" "https://$DOMAIN"; do
  healthy=false
  for attempt in {1..12}; do
    if check_target "$target"; then
      healthy=true
      break
    fi
    printf 'Health validation not ready: %s (attempt %s/12)\n' "$target" "$attempt" >&2
    sleep 5
  done
  [[ "$healthy" == true ]] || fail "Health/Firebase validation failed for $target after AMS restart"
done

deployed_commit="$(sudo -n -u "$APP_USER" -- git -C "$APP_DIR" rev-parse HEAD)"
printf 'DEPLOY_%s_OK: %s (%s, service=%s)\n' "${DEPLOYMENT_ENV^^}" "$deployed_commit" "$DOMAIN" "$SERVICE_NAME"
