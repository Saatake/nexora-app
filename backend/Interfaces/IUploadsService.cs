using Microsoft.AspNetCore.Http;
using Nexora.Api.Models;

namespace Nexora.Api.Interfaces;

public interface IStorageService
{
    Task<string> UploadFileAsync(IFormFile file, string userId, string filePrefix);
    Task<StoredFile> UploadStoredFileAsync(IFormFile file, string userId, string filePrefix, CancellationToken ct = default);
    Task<StoredFile?> FindStoredFileAsync(string? mediaUrlOrReference, CancellationToken ct = default);
    Task<byte[]?> ReadAllBytesAsync(StoredFile storedFile, CancellationToken ct = default);
    Task<Stream?> OpenReadAsync(StoredFile storedFile, CancellationToken ct = default);
}
