# Repository-specific deployment handoff

After successfully committing and pushing changes, offer the option to deploy to the Linux VPS using the active procedure in `docs/panduan-deploy-vps.md`. Provide a command for the operator's current shell and the verified target; distinguish staging from production. If the pushed branch is not `origin/main`, explain that it must first be merged into `main`.

The VPS is shared with other applications. Only target the AMS service; do not modify firewall settings or restart proxy or other application services. Do not execute a remote deployment without the user's explicit approval. Providing a command is not confirmation that deployment has occurred.

# Evaluation checklist

When repository work is completed, update `docs/evaluasi-staging.md` with a green checked item (`- [x] ✅`) for the specific verified work, its environment and evidence. Keep unfinished, deferred, or unverified work unchecked; a local result does not imply staging deployment, production readiness, or completion of the broader phase. Preserve the historical baseline and existing entries.

For Customer Portal work, also check off the completed item in `docs/customer-portal.md` using the same rule, check a stage only after all of its sub-items are done, and record design changes in that file's history section.
