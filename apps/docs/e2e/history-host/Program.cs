// The change-history e2e's backend (tarol-svelte docs/migration/change-history.md): an in-memory Tarol app whose items are
// opened, renamed and retired through generated entries, with Tarol.Audit's change log at GET /history (MapAudit) and an
// OpenAPI document for tarol-codegen. A test scheme reads "Authorization: Bearer <user>" (no identity provider): it is a
// test host, never a sample to copy.
using System.Security.Claims;
using System.Text.Encodings.Web;
using HistoryHost;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;
using Tarol.Audit;
using Tarol.Changes;
using Tarol.Persistence;
using Tarol.Changes.AspNetCore;
using Tarol.Security;

var builder = WebApplication.CreateSlimBuilder(args);
builder.Services.AddTarol(HostJson.Default, codec => codec.Add<Item>())
    .UseInMemoryStore()
    .AddSecurity(roles => roles.Authenticated().May<OpenItem>().May<RenameItem>().May<RetireItem>())
    .AddEndpoints()
    .AddAudit(a => a.Add<Item>()).UseInMemoryAudit();
builder.Services.AddAuthentication("test").AddScheme<AuthenticationSchemeOptions, BearerUser>("test", null);
builder.Services.AddAuthorizationBuilder().AddPolicy("items", p => p.RequireAuthenticatedUser()).AddPolicy("audit:read", p => p.RequireAuthenticatedUser());
builder.Services.AddOpenApi(o => o.AddTarolEndpoints());
var origins = (builder.Configuration["History:BrowserOrigins"] ?? "http://localhost:5173").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
builder.Services.AddCors(cors => cors.AddPolicy("browser", p => p.WithOrigins(origins).AllowAnyMethod().WithTarolHeaders()));

var app = builder.Build();
app.UseCors("browser");
app.UseAuthentication();
app.UseAuthorization();
app.MapOpenApi();
app.MapChanges();
app.MapAudit("/history", "audit:read");
app.MapGet("/health", () => "ok");
app.Run();

/// <summary>"Authorization: Bearer ada" signs in as the user ada of one fixed tenant (a test scheme).</summary>
internal sealed class BearerUser(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    private const string Tenant = "0196f000-0000-7000-8000-0000000000aa";

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.Ordinal) || header.Length <= 7)
            return Task.FromResult(AuthenticateResult.NoResult());
        Claim[] claims = [new("sub", header[7..]), new("tenant", Tenant)];
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(new ClaimsIdentity(claims, "test", "sub", "role")), "test")));
    }
}
