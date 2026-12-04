using System.Security.Cryptography;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Microsoft.EntityFrameworkCore;
using Nexora.Api.Data;
using Nexora.Api.Helpers;
using Nexora.Api.Interfaces;
using Nexora.Api.Models;

namespace Nexora.Api.Services;

public class StorageService : IStorageService
{
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;
    private readonly AppDbContext _context;

    public StorageService(IConfiguration configuration, IWebHostEnvironment environment, AppDbContext context)
    {
        _configuration = configuration;
        _environment = environment;
        _context = context;
    }

    public async Task<string> UploadFileAsync(IFormFile file, string userId, string filePrefix)
    {
        var stored = await UploadStoredFileAsync(file, userId, filePrefix);
        return MediaUrlHelper.BuildMediaUrl(stored.PublicId);
    }

    public async Task<StoredFile> UploadStoredFileAsync(
        IFormFile file,
        string userId,
        string filePrefix,
        CancellationToken ct = default)
    {
        await using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer, ct);
        var bytes = buffer.ToArray();

        var sha256 = Convert.ToHexStringLower(SHA256.HashData(bytes));
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        var contentType = GetContentType(extension);
        var blobFileName = $"{filePrefix}--{Guid.NewGuid():N}{extension}";
        var localUserId = Path.GetFileName(userId);
        if (string.IsNullOrWhiteSpace(localUserId))
            localUserId = "anon";

        var storageKey = $"{localUserId}/{blobFileName}";
        var connectionString = _configuration["Storage:ConnectionString"];
        string containerName;

        if (string.IsNullOrWhiteSpace(connectionString))
        {
            if (!_environment.IsDevelopment())
                throw new InvalidOperationException("Storage:ConnectionString não configurado.");

            var localRoot = Path.Combine(GetPrivateLocalRoot(), localUserId);
            Directory.CreateDirectory(localRoot);
            var localPath = Path.Combine(localRoot, blobFileName);
            await File.WriteAllBytesAsync(localPath, bytes, ct);
            containerName = "local";
        }
        else
        {
            containerName = GetPrivateContainerName();
            var blobServiceClient = new BlobServiceClient(connectionString);
            var containerClient = blobServiceClient.GetBlobContainerClient(containerName);

            await containerClient.CreateIfNotExistsAsync(PublicAccessType.None, cancellationToken: ct);
            var blobClient = containerClient.GetBlobClient(storageKey);

            var headers = new BlobHttpHeaders { ContentType = contentType };
            await using var stream = new MemoryStream(bytes, writable: false);
            await blobClient.UploadAsync(stream, new BlobUploadOptions { HttpHeaders = headers }, ct);
        }

        var storedFile = new StoredFile
        {
            PublicId = Guid.NewGuid(),
            StorageKey = storageKey,
            ContainerName = containerName,
            Kind = filePrefix,
            ContentType = contentType,
            OriginalFileName = Path.GetFileName(file.FileName),
            SizeBytes = bytes.LongLength,
            Sha256 = sha256,
            OwnerUserId = userId,
            CreatedAt = DateTime.UtcNow
        };

        _context.StoredFiles.Add(storedFile);
        await _context.SaveChangesAsync(ct);

        return storedFile;
    }

    public async Task<StoredFile?> FindStoredFileAsync(string? mediaUrlOrReference, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(mediaUrlOrReference))
            return null;

        var trimmed = mediaUrlOrReference.Trim();
        if (MediaUrlHelper.TryExtractPublicId(trimmed, out var publicId))
            return await _context.StoredFiles.FirstOrDefaultAsync(sf => sf.PublicId == publicId, ct);

        var existingLegacy = await _context.StoredFiles
            .FirstOrDefaultAsync(sf => sf.LegacySourceUrl == trimmed, ct);
        if (existingLegacy is not null)
            return existingLegacy;

        var defaultContainer = string.IsNullOrWhiteSpace(_configuration["Storage:ConnectionString"])
            ? "local"
            : (_configuration["Storage:Container"] ?? "projects");

        if (!MediaUrlHelper.TryParseLegacyBlobLocation(trimmed, defaultContainer, out var container, out var storageKey))
            return null;

        var inferred = LegacyMediaBackfillService.CreateStoredFileFromLegacy(
            trimmed, container, storageKey, ownerFallback: null, kindHint: null);

        _context.StoredFiles.Add(inferred);
        await _context.SaveChangesAsync(ct);
        return inferred;
    }

    public async Task<byte[]?> ReadAllBytesAsync(StoredFile storedFile, CancellationToken ct = default)
    {
        await using var stream = await OpenReadAsync(storedFile, ct);
        if (stream is null)
            return null;

        await using var ms = new MemoryStream();
        await stream.CopyToAsync(ms, ct);
        return ms.ToArray();
    }

    public async Task<Stream?> OpenReadAsync(StoredFile storedFile, CancellationToken ct = default)
    {
        var connectionString = _configuration["Storage:ConnectionString"];
        if (string.IsNullOrWhiteSpace(connectionString) ||
            string.Equals(storedFile.ContainerName, "local", StringComparison.OrdinalIgnoreCase))
        {
            var localPath = ResolveExistingLocalPath(storedFile.StorageKey);
            if (localPath is null)
                return null;

            return new FileStream(localPath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true);
        }

        var blobServiceClient = new BlobServiceClient(connectionString);
        var containerClient = blobServiceClient.GetBlobContainerClient(storedFile.ContainerName);
        var blobClient = containerClient.GetBlobClient(storedFile.StorageKey);

        var exists = await blobClient.ExistsAsync(ct);
        if (!exists.Value)
            return null;

        return await blobClient.OpenReadAsync(cancellationToken: ct);
    }

    private string GetPrivateContainerName()
    {
        var configured = _configuration["Storage:PrivateContainer"];
        return string.IsNullOrWhiteSpace(configured) ? "agora-private" : configured.Trim();
    }

    private string GetPrivateLocalRoot() =>
        Path.Combine(_environment.ContentRootPath, "App_Data", "uploads");

    private string? ResolveExistingLocalPath(string storageKey)
    {
        var sanitizedSegments = storageKey.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (sanitizedSegments.Length == 0 || sanitizedSegments.Any(s => s is "." or ".."))
            return null;

        var privateRoot = Path.GetFullPath(GetPrivateLocalRoot());
        var privateCandidate = Path.GetFullPath(Path.Combine(new[] { privateRoot }.Concat(sanitizedSegments).ToArray()));
        if (privateCandidate.StartsWith(privateRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) &&
            File.Exists(privateCandidate))
        {
            return privateCandidate;
        }

        var legacyWebRoot = _environment.WebRootPath ?? Path.Combine(_environment.ContentRootPath, "wwwroot");
        var legacyRoot = Path.GetFullPath(Path.Combine(legacyWebRoot, "uploads"));
        var legacyCandidate = Path.GetFullPath(Path.Combine(new[] { legacyRoot }.Concat(sanitizedSegments).ToArray()));
        if (legacyCandidate.StartsWith(legacyRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) &&
            File.Exists(legacyCandidate))
        {
            return legacyCandidate;
        }

        return null;
    }

    public static string GetContentType(string extension) => extension.ToLowerInvariant() switch
    {
        ".jpg" or ".jpeg" => "image/jpeg",
        ".png" => "image/png",
        ".webp" => "image/webp",
        ".pdf" => "application/pdf",
        _ => "application/octet-stream"
    };
}
