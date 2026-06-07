@description('Container App managed identity principal id')
param containerAppPrincipalId string

@description('Inventory-sync Container Apps Job managed identity principal id')
param inventorySyncJobPrincipalId string

@description('kv-finaiops resource id')
param finaiopsKeyVaultId string

@description('Shared Fabric-creds Key Vault resource id (existing; named kv-kpi-platform, a legacy name)')
param fabricKeyVaultId string

@description('ACR resource id')
param acrId string

var keyVaultSecretsUserRole = '4633458b-17de-408a-b874-0445c86b69e6'
var acrPullRole = '7f951dda-4ed3-4680-a7ca-43fe172d538d'

// Full vault on kv-finaiops
resource kvFinaiopsRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(finaiopsKeyVaultId, containerAppPrincipalId, 'kv-secrets-user')
  scope: resourceGroup()
  properties: {
    principalId: containerAppPrincipalId
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultSecretsUserRole)
    principalType: 'ServicePrincipal'
  }
}

// Note: scoping role at secret level requires deployment script (Bicep can't target secret directly with cross-RG scope).
// Placeholder: full vault read on the shared Fabric-creds vault (kv-kpi-platform, legacy name) — to be tightened post-deploy via deployment script (see infra/README.md).
resource kvFabricRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(fabricKeyVaultId, containerAppPrincipalId, 'kv-fabric-secret')
  properties: {
    principalId: containerAppPrincipalId
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultSecretsUserRole)
    principalType: 'ServicePrincipal'
  }
}

// AcrPull on ACR
resource acrPullAssignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acrId, containerAppPrincipalId, 'acr-pull')
  properties: {
    principalId: containerAppPrincipalId
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPullRole)
    principalType: 'ServicePrincipal'
  }
}

// kv-finaiops Secrets User for inventory-sync job
resource kvFinaiopsRoleJob 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(finaiopsKeyVaultId, inventorySyncJobPrincipalId, 'kv-secrets-user-job')
  scope: resourceGroup()
  properties: {
    principalId: inventorySyncJobPrincipalId
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultSecretsUserRole)
    principalType: 'ServicePrincipal'
  }
}

// AcrPull on ACR for inventory-sync job
resource acrPullJob 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acrId, inventorySyncJobPrincipalId, 'acr-pull-job')
  properties: {
    principalId: inventorySyncJobPrincipalId
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPullRole)
    principalType: 'ServicePrincipal'
  }
}
