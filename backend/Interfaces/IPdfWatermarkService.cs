namespace Nexora.Api.Interfaces;

public record WatermarkMetadata(
    Guid ProjectPublicId,
    string AuthorName,
    string VerificationCode,
    DateTime DownloadedAtUtc);

public record WatermarkedPdfResult(
    byte[] PdfBytes,
    string SignatureHex,
    bool WatermarkApplied);

public enum PdfInspectionStatus
{
    None,
    AuthenticWithTrace,
    Tampered,
    InvalidPdf
}

public enum WatermarkSource
{
    None,
    InvisiblePageLayer,
    DocumentMetadata
}

public record PdfInspectionResult(
    PdfInspectionStatus Status,
    bool HasWatermark,
    bool IsTampered,
    WatermarkSource WatermarkSource,
    string FileSha256,
    Guid? ProjectPublicId,
    string? VerificationCode,
    string? AuthorName,
    DateTime? DownloadedAtUtc,
    string? SignatureHex);

public interface IPdfWatermarkService
{
    string ComputeSha256Hex(byte[] bytes);
    string GenerateVerificationCode();
    WatermarkedPdfResult ApplyInvisibleWatermark(byte[] pdfBytes, WatermarkMetadata metadata);
    PdfInspectionResult InspectPdf(byte[] pdfBytes);
}
