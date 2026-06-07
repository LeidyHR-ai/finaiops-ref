targetScope = 'subscription'

@description('Resource group name')
param resourceGroupName string = 'rg-finaiops-prod'

@description('Azure region')
param location string = 'eastus2'

@description('Suffix for resource naming (lowercase, 3-10 chars)')
@minLength(3)
@maxLength(10)
param namePrefix string = 'finaiops'

@description('Existing shared Key Vault resource id holding fabric-creds-test (named kv-kpi-platform, a legacy name from a discontinued sibling product)')
param existingFabricKeyVaultId string

@description('Postgres admin email (Azure AD admin)')
param postgresAdminEmail string

@description('Container image (full ACR path with tag)')
param containerImage string

@description('Container image for the inventory-sync Container Apps Job (full ACR path with tag)')
param containerImageInventorySync string

resource rg 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: resourceGroupName
  location: location
}

module logs 'modules/log-analytics.bicep' = {
  scope: rg
  name: 'logs'
  params: { namePrefix: namePrefix, location: location }
}

module acr 'modules/container-registry.bicep' = {
  scope: rg
  name: 'acr'
  params: { namePrefix: namePrefix, location: location }
}

module pg 'modules/postgres.bicep' = {
  scope: rg
  name: 'postgres'
  params: { namePrefix: namePrefix, location: location, adminEmail: postgresAdminEmail }
}

module kv 'modules/key-vault.bicep' = {
  scope: rg
  name: 'kv'
  params: { namePrefix: namePrefix, location: location }
}

module ca 'modules/container-app.bicep' = {
  scope: rg
  name: 'containerApp'
  params: {
    namePrefix: namePrefix
    location: location
    logAnalyticsWorkspaceId: logs.outputs.workspaceId
    acrLoginServer: acr.outputs.loginServer
    containerImage: containerImage
    keyVaultUri: kv.outputs.vaultUri
    postgresFqdn: pg.outputs.fqdn
  }
}

module js 'modules/inventory-sync-job.bicep' = {
  scope: rg
  name: 'inventorySyncJob'
  params: {
    namePrefix: namePrefix
    location: location
    managedEnvironmentId: ca.outputs.managedEnvironmentId
    acrLoginServer: acr.outputs.loginServer
    containerImage: containerImageInventorySync
    keyVaultUri: kv.outputs.vaultUri
    postgresFqdn: pg.outputs.fqdn
  }
}

module roles 'modules/role-assignments.bicep' = {
  scope: rg
  name: 'roles'
  params: {
    containerAppPrincipalId: ca.outputs.principalId
    inventorySyncJobPrincipalId: js.outputs.principalId
    finaiopsKeyVaultId: kv.outputs.vaultId
    fabricKeyVaultId: existingFabricKeyVaultId
    acrId: acr.outputs.acrId
  }
}

output containerAppFqdn string = ca.outputs.fqdn
output acrLoginServer string = acr.outputs.loginServer
output inventorySyncJobPrincipalId string = js.outputs.principalId
output inventorySyncJobName string = js.outputs.jobName
