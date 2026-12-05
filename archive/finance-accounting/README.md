# Finance & Accounting — Archived

**Status:** archived and disabled in the application as of 5 December 2026.

The Finance & Accounting navigation, dashboard entry, global-search entries, RBAC resource editor entry, and application route have been removed. The session access check also denies this module, including accounts with full access.

Financial records and the historical implementation have not been deleted or migrated. The former UI source remains under `src/components/modules/supporting/FinanceModule.tsx` and `src/components/modules/supporting/finance/`; existing financial sync records remain readable under legacy permissions, while server-side sync writes, deletes, purge, restore, and full-reset operations preserve financial keys unchanged. IT Hub provenance summaries and purge/restore exclude Finance data, so it remains unchanged. An existing unsynchronized financial change may remain local and require reconciliation; it must not be discarded to restore general sync.

Sales and Warehouse FOC order, stock-allocation, and delivery workflows remain operational and no longer link to Finance invoice or journal screens. See [the historical Finance blueprint](../../docs/blueprint-finance-accounting.md) and [FOC workflow notes](../../docs/Alur-FOC.md).
