import { BlobServiceClient } from '@azure/storage-blob';
import { DefaultAzureCredential } from '@azure/identity';

/**
 * Cliente Blob Storage para FinAiOps.
 *
 * Auth: Managed Identity del Container App con role
 * `Storage Blob Data Contributor` sobre el storage account configurado en
 * `BLOB_CONTRACT_STORAGE_URL`.
 *
 * Container: `tag-contracts` (creado al primer uso si no existe).
 * Path por archivo: `<tenantId>/contract_v<N>.md`.
 *
 * Single-tenant hoy: storage account `stfinaiopscontractsti724`.
 * Multi-tenant Fase 1: cada cliente provisiona su propio storage con patrón
 * `stfinaiopscontracts<tenantId-lowercase>`.
 */

const CONTAINER_NAME = 'tag-contracts';

function getServiceClient(): BlobServiceClient {
  const url = process.env.BLOB_CONTRACT_STORAGE_URL;
  if (!url) {
    throw new Error('BLOB_CONTRACT_STORAGE_URL env var no está configurada');
  }
  return new BlobServiceClient(url, new DefaultAzureCredential());
}

export interface UploadResult {
  path: string;
  requestId: string;
}

export async function uploadContractMd(
  tenantId: string,
  version: number,
  content: string,
): Promise<UploadResult> {
  const serviceClient = getServiceClient();
  const containerClient = serviceClient.getContainerClient(CONTAINER_NAME);
  await containerClient.createIfNotExists();

  const path = `${tenantId}/contract_v${version}.md`;
  const blobClient = containerClient.getBlockBlobClient(path);

  const buffer = Buffer.from(content, 'utf-8');
  const result = await blobClient.upload(content, buffer.length);

  return { path, requestId: result.requestId ?? '' };
}
