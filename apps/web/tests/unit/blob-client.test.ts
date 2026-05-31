import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockUpload = vi.fn().mockResolvedValue({ requestId: 'mock-request-id' });
  const mockGetBlockBlobClient = vi.fn(() => ({ upload: mockUpload }));
  const mockCreateIfNotExists = vi.fn().mockResolvedValue({});
  const mockGetContainerClient = vi.fn(() => ({
    createIfNotExists: mockCreateIfNotExists,
    getBlockBlobClient: mockGetBlockBlobClient,
  }));
  return {
    mockUpload,
    mockGetBlockBlobClient,
    mockCreateIfNotExists,
    mockGetContainerClient,
  };
});

vi.mock('@azure/storage-blob', () => ({
  BlobServiceClient: class {
    getContainerClient = mocks.mockGetContainerClient;
  },
}));
vi.mock('@azure/identity', () => ({
  DefaultAzureCredential: class {},
}));

beforeEach(() => {
  mocks.mockUpload.mockClear();
  mocks.mockGetBlockBlobClient.mockClear();
  mocks.mockCreateIfNotExists.mockClear();
  mocks.mockGetContainerClient.mockClear();
  process.env.BLOB_CONTRACT_STORAGE_URL = 'https://stfinaiopscontractsti724.blob.core.windows.net';
});

import { uploadContractMd } from '@/lib/azure/blob';

describe('uploadContractMd', () => {
  it('uploads MD content under tenant-prefixed path', async () => {
    const result = await uploadContractMd('TI724', 1, '# Test MD content');
    expect(result.path).toBe('TI724/contract_v1.md');
    expect(mocks.mockGetBlockBlobClient).toHaveBeenCalledWith('TI724/contract_v1.md');
    expect(mocks.mockUpload).toHaveBeenCalled();
  });

  it('throws when BLOB_CONTRACT_STORAGE_URL is not set', async () => {
    delete process.env.BLOB_CONTRACT_STORAGE_URL;
    await expect(uploadContractMd('TI724', 1, '# test')).rejects.toThrow(
      /BLOB_CONTRACT_STORAGE_URL/,
    );
  });
});
