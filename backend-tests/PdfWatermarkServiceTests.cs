using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Configuration;
using Nexora.Api.Interfaces;
using Nexora.Api.Services;
using PdfSharp.Pdf;
using PdfSharp.Pdf.IO;

public class PdfWatermarkServiceTests
{
    private static PdfWatermarkService CreateService(string? hmacKey = "super-secret-watermark-key-32-chars!!")
    {
        var values = new Dictionary<string, string?>
        {
            ["Jwt:Key"] = "A7fK9xQ2mL8pZrT5vWcN4yHjU6sB3eD1"
        };
        if (hmacKey is not null)
            values["Security:WatermarkHmacKey"] = hmacKey;

        var config = new ConfigurationBuilder().AddInMemoryCollection(values).Build();
        return new PdfWatermarkService(config);
    }

    private static byte[] CreateSamplePdf(int pageCount = 1)
    {
        using var doc = new PdfDocument();
        doc.Info.Title = "Artigo Científico Teste";

        var font = new PdfDictionary(doc);
        font.Elements["/Type"] = new PdfName("/Font");
        font.Elements["/Subtype"] = new PdfName("/Type1");
        font.Elements["/BaseFont"] = new PdfName("/Helvetica");
        doc.Internals.AddObject(font);

        for (var i = 0; i < pageCount; i++)
        {
            var page = doc.AddPage();
            var resources = page.Elements.GetDictionary("/Resources");
            if (resources is null)
            {
                resources = new PdfDictionary(doc);
                page.Elements["/Resources"] = resources;
            }
            var fonts = resources.Elements.GetDictionary("/Font");
            if (fonts is null)
            {
                fonts = new PdfDictionary(doc);
                resources.Elements["/Font"] = fonts;
            }
            fonts.Elements["/F1"] = font.Reference!;

            var content = $"BT /F1 12 Tf 72 720 Td (Pagina {i + 1} - Conteudo academico original) Tj ET\n";
            page.Contents.AppendContent().CreateStream(Encoding.ASCII.GetBytes(content));
        }

        using var ms = new MemoryStream();
        doc.Save(ms, false);
        return ms.ToArray();
    }

    [Fact]
    public void ComputeSha256Hex_ProducesLowercase64CharHex()
    {
        var service = CreateService();
        var hash = service.ComputeSha256Hex(Encoding.UTF8.GetBytes("agora-test"));

        Assert.Equal(64, hash.Length);
        Assert.Matches("^[0-9a-f]{64}$", hash);
        Assert.Equal(hash, service.ComputeSha256Hex(Encoding.UTF8.GetBytes("agora-test")));
    }

    [Fact]
    public void GenerateVerificationCode_MatchesExpectedPatternAndVaries()
    {
        var service = CreateService();
        var codes = Enumerable.Range(0, 20).Select(_ => service.GenerateVerificationCode()).ToList();

        Assert.All(codes, code => Assert.Matches("^AGR-[A-Z2-9]{4}-[A-Z2-9]{4}$", code));
        Assert.True(codes.Distinct().Count() > 15);
    }

    [Fact]
    public void ApplyInvisibleWatermark_ThenInspectPdf_ExtractsSignedMetadataAndPreservesContent()
    {
        var service = CreateService();
        var original = CreateSamplePdf(pageCount: 2);
        var projectPublicId = Guid.NewGuid();
        var downloadedAt = new DateTime(2026, 12, 3, 14, 30, 0, DateTimeKind.Utc);
        var code = service.GenerateVerificationCode();
        var metadata = new WatermarkMetadata(projectPublicId, "João Conceição", code, downloadedAt);

        var stamped = service.ApplyInvisibleWatermark(original, metadata);

        Assert.True(stamped.WatermarkApplied);
        Assert.Matches("^[0-9a-f]{64}$", stamped.SignatureHex);

        var inspected = service.InspectPdf(stamped.PdfBytes);
        Assert.Equal(PdfInspectionStatus.AuthenticWithTrace, inspected.Status);
        Assert.True(inspected.HasWatermark);
        Assert.False(inspected.IsTampered);
        Assert.Equal(WatermarkSource.InvisiblePageLayer, inspected.WatermarkSource);
        Assert.Equal(projectPublicId, inspected.ProjectPublicId);
        Assert.Equal(code, inspected.VerificationCode);
        Assert.Equal("João Conceição", inspected.AuthorName);
        Assert.Equal(downloadedAt, inspected.DownloadedAtUtc);
        Assert.Equal(stamped.SignatureHex, inspected.SignatureHex);
    }

    [Fact]
    public void ApplyInvisibleWatermark_SurvivesMetadataStrippingViaInvisiblePageLayer()
    {
        var service = CreateService();
        var original = CreateSamplePdf(pageCount: 2);
        var projectPublicId = Guid.NewGuid();
        var downloadedAt = new DateTime(2026, 12, 3, 15, 0, 0, DateTimeKind.Utc);
        var code = service.GenerateVerificationCode();

        var stamped = service.ApplyInvisibleWatermark(
            original,
            new WatermarkMetadata(projectPublicId, "Maria Eduarda", code, downloadedAt));

        using var readStream = new MemoryStream(stamped.PdfBytes);
        using var modifiedDoc = PdfReader.Open(readStream, PdfDocumentOpenMode.Modify);
        modifiedDoc.Info.Elements.Clear();
        using var strippedStream = new MemoryStream();
        modifiedDoc.Save(strippedStream, false);

        var inspected = service.InspectPdf(strippedStream.ToArray());

        Assert.Equal(PdfInspectionStatus.AuthenticWithTrace, inspected.Status);
        Assert.True(inspected.HasWatermark);
        Assert.False(inspected.IsTampered);
        Assert.Equal(WatermarkSource.InvisiblePageLayer, inspected.WatermarkSource);
        Assert.Equal(projectPublicId, inspected.ProjectPublicId);
        Assert.Equal(code, inspected.VerificationCode);
        Assert.Equal("Maria Eduarda", inspected.AuthorName);
    }

    [Fact]
    public void InspectPdf_DetectsTamperedWatermarkPayload()
    {
        var service = CreateService();
        var original = CreateSamplePdf(pageCount: 1);
        var projectPublicId = Guid.NewGuid();
        var code = service.GenerateVerificationCode();
        var stamped = service.ApplyInvisibleWatermark(
            original,
            new WatermarkMetadata(projectPublicId, "Autor Original", code, DateTime.UtcNow));

        using var readStream = new MemoryStream(stamped.PdfBytes);
        using var doc = PdfReader.Open(readStream, PdfDocumentOpenMode.Modify);
        doc.Info.Elements.Clear();

        foreach (var page in doc.Pages)
        {
            for (var i = 0; i < page.Contents.Elements.Count; i++)
            {
                var content = page.Contents.Elements.GetObject(i) as PdfDictionary;
                if (content?.Stream is null) continue;
                var raw = Encoding.ASCII.GetString(content.Stream.UnfilteredValue);
                if (raw.Contains("AGORA-VERIFIED|", StringComparison.Ordinal))
                {
                    var forged = Regex.Replace(raw, @"AGR-[A-Z2-9]{4}-[A-Z2-9]{4}", "AGR-FAKE-9999");
                    content.Stream.Value = Encoding.ASCII.GetBytes(forged);
                    content.Elements.Remove("/Filter");
                }
            }
        }

        using var tamperedStream = new MemoryStream();
        doc.Save(tamperedStream, false);

        var inspected = service.InspectPdf(tamperedStream.ToArray());

        Assert.Equal(PdfInspectionStatus.Tampered, inspected.Status);
        Assert.True(inspected.IsTampered);
    }

    [Fact]
    public void InspectPdf_PlainPdfWithoutWatermark_ReturnsNoneAndComputesSha256()
    {
        var service = CreateService();
        var original = CreateSamplePdf(pageCount: 1);
        var expectedSha = service.ComputeSha256Hex(original);

        var inspected = service.InspectPdf(original);

        Assert.Equal(PdfInspectionStatus.None, inspected.Status);
        Assert.False(inspected.HasWatermark);
        Assert.False(inspected.IsTampered);
        Assert.Equal(expectedSha, inspected.FileSha256);
    }

    [Fact]
    public void Service_FallsBackToJwtDerivedKeyWhenExplicitWatermarkKeyMissing()
    {
        var service = CreateService(hmacKey: null);
        var original = CreateSamplePdf(pageCount: 1);
        var id = Guid.NewGuid();
        var code = service.GenerateVerificationCode();

        var stamped = service.ApplyInvisibleWatermark(
            original,
            new WatermarkMetadata(id, "Autor Fallback", code, DateTime.UtcNow));
        var inspected = service.InspectPdf(stamped.PdfBytes);

        Assert.Equal(PdfInspectionStatus.AuthenticWithTrace, inspected.Status);
        Assert.Equal(id, inspected.ProjectPublicId);
    }
}
