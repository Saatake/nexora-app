using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging.Abstractions;
using Nexora.Api.Interfaces;
using PdfSharp.Pdf;
using PdfSharp.Pdf.IO;
using UglyToad.PdfPig.Tokens;
using PigPdfDocument = UglyToad.PdfPig.PdfDocument;

namespace Nexora.Api.Services;

public partial class PdfWatermarkService : IPdfWatermarkService
{
    private const string PayloadPrefix = "AGORA-VERIFIED";
    private const string CodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private readonly byte[] _hmacKey;
    private readonly ILogger<PdfWatermarkService> _logger;

    public PdfWatermarkService(IConfiguration configuration, ILogger<PdfWatermarkService>? logger = null)
    {
        _logger = logger ?? NullLogger<PdfWatermarkService>.Instance;

        var explicitKey = configuration["Security:WatermarkHmacKey"];
        if (!string.IsNullOrWhiteSpace(explicitKey))
        {
            _hmacKey = SHA256.HashData(Encoding.UTF8.GetBytes(explicitKey));
        }
        else
        {
            var jwtKey = configuration["Jwt:Key"];
            if (string.IsNullOrWhiteSpace(jwtKey))
                throw new InvalidOperationException("Security:WatermarkHmacKey ou Jwt:Key deve estar configurado.");

            _hmacKey = SHA256.HashData(Encoding.UTF8.GetBytes($"agora-watermark:{jwtKey}"));
        }
    }

    public string ComputeSha256Hex(byte[] bytes)
    {
        var hash = SHA256.HashData(bytes);
        return Convert.ToHexStringLower(hash);
    }

    public string GenerateVerificationCode()
    {
        Span<char> part1 = stackalloc char[4];
        Span<char> part2 = stackalloc char[4];

        for (var i = 0; i < 4; i++)
        {
            part1[i] = CodeAlphabet[RandomNumberGenerator.GetInt32(CodeAlphabet.Length)];
            part2[i] = CodeAlphabet[RandomNumberGenerator.GetInt32(CodeAlphabet.Length)];
        }

        return $"AGR-{new string(part1)}-{new string(part2)}";
    }

    public WatermarkedPdfResult ApplyInvisibleWatermark(byte[] pdfBytes, WatermarkMetadata metadata)
    {
        var utcDownloaded = metadata.DownloadedAtUtc.Kind == DateTimeKind.Utc
            ? metadata.DownloadedAtUtc
            : metadata.DownloadedAtUtc.ToUniversalTime();

        var authorName = (metadata.AuthorName ?? string.Empty).Trim();
        var encodedAuthor = Base64UrlEncode(Encoding.UTF8.GetBytes(authorName));
        var unsignedPayload = $"{PayloadPrefix}|{metadata.ProjectPublicId:D}|{metadata.VerificationCode}|{utcDownloaded:O}|{encodedAuthor}";
        var hmacHex = ComputeHmacHex(unsignedPayload);
        var fullPayload = $"{unsignedPayload}|{hmacHex}";

        try
        {
            using var input = new MemoryStream(pdfBytes, writable: false);
            using var document = PdfReader.Open(input, PdfDocumentOpenMode.Modify);

            document.Info.Elements["/Creator"] = new PdfString("Ágora");
            document.Info.Elements["/AgoraPlatform"] = new PdfString("Agora");
            document.Info.Elements["/AgoraProjectId"] = new PdfString(metadata.ProjectPublicId.ToString("D"));
            document.Info.Elements["/AgoraAuthor"] = new PdfString(authorName);
            document.Info.Elements["/AgoraCode"] = new PdfString(metadata.VerificationCode);
            document.Info.Elements["/AgoraDownloadedAt"] = new PdfString(utcDownloaded.ToString("O"));
            document.Info.Elements["/AgoraSignature"] = new PdfString(hmacHex);
            document.Info.Elements["/AgoraPayload"] = new PdfString(fullPayload);

            var fontDict = new PdfDictionary(document);
            fontDict.Elements["/Type"] = new PdfName("/Font");
            fontDict.Elements["/Subtype"] = new PdfName("/Type1");
            fontDict.Elements["/BaseFont"] = new PdfName("/Helvetica");
            document.Internals.AddObject(fontDict);

            var escapedPayload = EscapePdfLiteralString(fullPayload);
            var streamText = $"\nq\nBT\n3 Tr\n/FAgoraWM 1 Tf\n1 0 0 1 2 2 Tm\n({escapedPayload}) Tj\nET\nQ\n";
            var streamBytes = Encoding.ASCII.GetBytes(streamText);

            foreach (var page in document.Pages)
            {
                var resources = page.Elements.GetDictionary("/Resources");
                if (resources is null)
                {
                    resources = new PdfDictionary(document);
                    page.Elements["/Resources"] = resources;
                }

                var fonts = resources.Elements.GetDictionary("/Font");
                if (fonts is null)
                {
                    fonts = new PdfDictionary(document);
                    resources.Elements["/Font"] = fonts;
                }

                fonts.Elements["/FAgoraWM"] = fontDict.Reference!;

                var content = page.Contents.AppendContent();
                content.CreateStream(streamBytes);
            }

            using var output = new MemoryStream();
            document.Save(output, false);
            return new WatermarkedPdfResult(output.ToArray(), hmacHex, WatermarkApplied: true);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Não foi possível aplicar marca d'água invisível ao PDF do projeto {ProjectPublicId}.", metadata.ProjectPublicId);
            return new WatermarkedPdfResult(pdfBytes, hmacHex, WatermarkApplied: false);
        }
    }

    public PdfInspectionResult InspectPdf(byte[] pdfBytes)
    {
        var fileSha256 = ComputeSha256Hex(pdfBytes);

        try
        {
            using var document = PigPdfDocument.Open(pdfBytes);
            PdfInspectionResult? validPageMatch = null;

            foreach (var page in document.GetPages())
            {
                var concatLetters = string.Concat(page.Letters.Select(letter => letter.Value));
                var candidateSources = new[] { concatLetters, page.Text };

                foreach (var source in candidateSources)
                {
                    if (string.IsNullOrEmpty(source) || !source.Contains($"{PayloadPrefix}|", StringComparison.Ordinal))
                        continue;

                    var matches = PayloadRegex().Matches(source);
                    if (matches.Count == 0)
                    {
                        return TamperedResult(WatermarkSource.InvisiblePageLayer, fileSha256);
                    }

                    foreach (Match match in matches)
                    {
                        if (!TryVerifyPayloadMatch(match.Value, WatermarkSource.InvisiblePageLayer, fileSha256, out var parsed))
                        {
                            return TamperedResult(WatermarkSource.InvisiblePageLayer, fileSha256);
                        }

                        validPageMatch ??= parsed;
                    }
                }
            }

            if (validPageMatch is not null)
                return validPageMatch;

            return InspectDocumentMetadata(document, fileSha256);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Falha ao inspecionar PDF enviado para verificação.");
            return new PdfInspectionResult(
                PdfInspectionStatus.InvalidPdf,
                HasWatermark: false,
                IsTampered: false,
                WatermarkSource.None,
                fileSha256,
                ProjectPublicId: null,
                VerificationCode: null,
                AuthorName: null,
                DownloadedAtUtc: null,
                SignatureHex: null);
        }
    }

    private PdfInspectionResult InspectDocumentMetadata(PigPdfDocument document, string fileSha256)
    {
        var dict = document.Information?.DocumentInformationDictionary;
        if (dict is null)
            return NoWatermarkResult(fileSha256);

        var payload = ReadDictionaryString(dict, "AgoraPayload");
        var code = ReadDictionaryString(dict, "AgoraCode");
        var signature = ReadDictionaryString(dict, "AgoraSignature");
        var projectId = ReadDictionaryString(dict, "AgoraProjectId");
        var author = ReadDictionaryString(dict, "AgoraAuthor");
        var downloadedAt = ReadDictionaryString(dict, "AgoraDownloadedAt");

        var hasAnyAgoraField = payload is not null || code is not null || signature is not null || projectId is not null || downloadedAt is not null;
        if (!hasAnyAgoraField)
            return NoWatermarkResult(fileSha256);

        if (payload is null || !TryVerifyPayloadMatch(payload, WatermarkSource.DocumentMetadata, fileSha256, out var result))
            return TamperedResult(WatermarkSource.DocumentMetadata, fileSha256);

        if ((code is not null && !string.Equals(code, result.VerificationCode, StringComparison.Ordinal)) ||
            (signature is not null && !string.Equals(signature, result.SignatureHex, StringComparison.OrdinalIgnoreCase)) ||
            (projectId is not null && (!Guid.TryParse(projectId, out var metaGuid) || metaGuid != result.ProjectPublicId)) ||
            (author is not null && !string.Equals(author, result.AuthorName, StringComparison.Ordinal)))
        {
            return TamperedResult(WatermarkSource.DocumentMetadata, fileSha256);
        }

        return result;
    }

    private bool TryVerifyPayloadMatch(string payload, WatermarkSource source, string fileSha256, out PdfInspectionResult result)
    {
        result = NoWatermarkResult(fileSha256);
        var parts = payload.Split('|');
        if (parts.Length != 6 || !string.Equals(parts[0], PayloadPrefix, StringComparison.Ordinal))
            return false;

        if (!Guid.TryParseExact(parts[1], "D", out var projectPublicId) || projectPublicId == Guid.Empty)
            return false;

        var verificationCode = parts[2];
        if (!DateTime.TryParse(parts[3], CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var downloadedAt))
            return false;

        var downloadedAtUtc = downloadedAt.Kind == DateTimeKind.Utc
            ? downloadedAt
            : downloadedAt.ToUniversalTime();

        if (!TryBase64UrlDecode(parts[4], out var authorBytes))
            return false;

        var authorName = Encoding.UTF8.GetString(authorBytes);
        var providedHmac = parts[5];

        var unsignedPayload = $"{parts[0]}|{parts[1]}|{parts[2]}|{parts[3]}|{parts[4]}";
        var expectedHmac = ComputeHmacHex(unsignedPayload);

        if (!FixedTimeHexEquals(providedHmac, expectedHmac))
            return false;

        result = new PdfInspectionResult(
            PdfInspectionStatus.AuthenticWithTrace,
            HasWatermark: true,
            IsTampered: false,
            source,
            fileSha256,
            projectPublicId,
            verificationCode,
            authorName,
            downloadedAtUtc,
            expectedHmac);
        return true;
    }

    private string ComputeHmacHex(string data)
    {
        var mac = HMACSHA256.HashData(_hmacKey, Encoding.UTF8.GetBytes(data));
        return Convert.ToHexStringLower(mac);
    }

    private static bool FixedTimeHexEquals(string left, string right)
    {
        if (left.Length != right.Length)
            return false;

        var leftBytes = Encoding.ASCII.GetBytes(left.ToLowerInvariant());
        var rightBytes = Encoding.ASCII.GetBytes(right.ToLowerInvariant());
        return CryptographicOperations.FixedTimeEquals(leftBytes, rightBytes);
    }

    private static string Base64UrlEncode(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static bool TryBase64UrlDecode(string input, out byte[] bytes)
    {
        bytes = [];
        try
        {
            var base64 = input.Replace('-', '+').Replace('_', '/');
            var padding = (4 - (base64.Length % 4)) % 4;
            if (padding > 0)
                base64 = base64 + new string('=', padding);

            bytes = Convert.FromBase64String(base64);
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static string EscapePdfLiteralString(string value) =>
        value.Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("(", "\\(", StringComparison.Ordinal)
            .Replace(")", "\\)", StringComparison.Ordinal);

    private static string? ReadDictionaryString(DictionaryToken dict, string key)
    {
        if (!dict.Data.TryGetValue(key, out var token))
            return null;

        return token switch
        {
            StringToken str => str.Data,
            HexToken hex => hex.Data,
            _ => null
        };
    }

    private static PdfInspectionResult NoWatermarkResult(string fileSha256) =>
        new(
            PdfInspectionStatus.None,
            HasWatermark: false,
            IsTampered: false,
            WatermarkSource.None,
            fileSha256,
            ProjectPublicId: null,
            VerificationCode: null,
            AuthorName: null,
            DownloadedAtUtc: null,
            SignatureHex: null);

    private static PdfInspectionResult TamperedResult(WatermarkSource source, string fileSha256) =>
        new(
            PdfInspectionStatus.Tampered,
            HasWatermark: true,
            IsTampered: true,
            source,
            fileSha256,
            ProjectPublicId: null,
            VerificationCode: null,
            AuthorName: null,
            DownloadedAtUtc: null,
            SignatureHex: null);

    [GeneratedRegex(@"AGORA-VERIFIED\|[0-9a-fA-F-]{36}\|AGR-[A-Za-z0-9-]+\|[^|\s]+\|[A-Za-z0-9_-]*\|[0-9a-fA-F]{64}", RegexOptions.CultureInvariant)]
    private static partial Regex PayloadRegex();
}
