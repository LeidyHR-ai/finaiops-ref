@description('Resource name prefix (same as other modules)')
param namePrefix string

@description('Azure region')
param location string

@description('Resource id of the existing Container Apps managed environment (finaiops-cae)')
param managedEnvironmentId string

@description('ACR login server (e.g. finaiopsacr.azurecr.io)')
param acrLoginServer string

@description('Container image (full ACR path with tag) for the inventory-sync job')
param containerImage string

@description('Key Vault URI for kv-finaiops (used by app to pull the postgres connection string secret)')
param keyVaultUri string

@description('Postgres FQDN — informational only; auth happens via KV secret pulled at runtime')
param postgresFqdn string

resource job 'Microsoft.App/jobs@2024-03-01' = {
  name: '${namePrefix}-inventory-sync'
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    environmentId: managedEnvironmentId
    configuration: {
      triggerType: 'Schedule'
      replicaTimeout: 600
      replicaRetryLimit: 1
      scheduleTriggerConfig: {
        cronExpression: '0 */2 * * *'
        parallelism: 1
        replicaCompletionCount: 1
      }
      registries: [
        {
          server: acrLoginServer
          identity: 'system'
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'inventory-sync'
          image: containerImage
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: [
            { name: 'KV_FINAIOPS_URI', value: keyVaultUri }
            { name: 'POSTGRES_FQDN', value: postgresFqdn }
            { name: 'NODE_ENV', value: 'production' }
          ]
        }
      ]
    }
  }
}

output principalId string = job.identity.principalId
output jobName string = job.name
