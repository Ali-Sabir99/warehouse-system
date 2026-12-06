# Warehouse Store 2 V2.4
Upload these files to the root of the existing GitHub repository, keeping api/warehouse.mjs in api/.
Update WebApi.gs in Apps Script separately. Do not change Code.gs.
Run setupGatewayKey in Apps Script, copy the generated value privately to Vercel > Settings > Environment Variables > WAREHOUSE_API_KEY (Production and Preview if used).
Deploy a new Apps Script version of Store 2; execute as Me, access Anyone. Redeploy the latest Git commit in Vercel after adding the environment variable. Test /api/warehouse on the Production domain.
Never commit the key or put it in index.html. No credentials are included in this archive.
