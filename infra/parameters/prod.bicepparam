using '../main.bicep'

param resourceGroupName = 'rg-finaiops-prod'
param location = 'eastus2'
param namePrefix = 'finaiops'
param existingFabricKeyVaultId = '/subscriptions/99583ee4-7198-4398-a886-2733adb2c918/resourceGroups/<rg-of-kv-kpi-platform>/providers/Microsoft.KeyVault/vaults/kv-kpi-platform'
param postgresAdminEmail = 'juan.perez@ti724.com'
param containerImage = 'finaiopsacr.azurecr.io/web:latest'
param containerImageInventorySync = 'finaiopsacr.azurecr.io/inventory-sync:latest'
