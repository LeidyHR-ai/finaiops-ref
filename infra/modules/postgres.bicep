@description('Resource name prefix')
param namePrefix string

@description('Region')
param location string

@description('Azure AD admin email')
param adminEmail string

@description('Postgres version')
param version string = '16'

@description('SKU')
param sku string = 'Standard_B1ms'

@description('Storage size in GB')
param storageSizeGB int = 32

resource pg 'Microsoft.DBforPostgreSQL/flexibleServers@2024-03-01-preview' = {
  name: '${namePrefix}-pg'
  location: location
  sku: { name: sku, tier: 'Burstable' }
  properties: {
    version: version
    storage: { storageSizeGB: storageSizeGB, autoGrow: 'Enabled' }
    backup: { backupRetentionDays: 7, geoRedundantBackup: 'Disabled' }
    highAvailability: { mode: 'Disabled' }
    network: { publicNetworkAccess: 'Disabled' }
    authConfig: {
      activeDirectoryAuth: 'Enabled'
      passwordAuth: 'Disabled'
      tenantId: subscription().tenantId
    }
  }
}

resource db 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2024-03-01-preview' = {
  parent: pg
  name: 'finaiops'
  properties: { charset: 'UTF8', collation: 'en_US.utf8' }
}

resource adAdmin 'Microsoft.DBforPostgreSQL/flexibleServers/administrators@2024-03-01-preview' = {
  parent: pg
  name: '${adminEmail}-oid'
  properties: {
    principalType: 'User'
    principalName: adminEmail
    tenantId: subscription().tenantId
  }
}

output fqdn string = pg.properties.fullyQualifiedDomainName
output serverId string = pg.id
output databaseName string = db.name
