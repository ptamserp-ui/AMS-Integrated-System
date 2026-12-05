export function isProtectedCatalogOrWebsiteKey(key: string): boolean {
  return key === 'product_catalog' || key === 'catalog_settings_v1' || key.startsWith('website_');
}
