using Throattlix.Models;

namespace Throattlix.Middleware
{
    public class RateLimitMiddleware
    {
        private readonly RequestDelegate _next;

        private readonly Dictionary<string, ClientRequestInfo>
            _clients = new();

        private readonly object _lock = new();

        private const int MaxRequests = 5;

        public RateLimitMiddleware(RequestDelegate next)
        {
            _next = next;
        }

        public async Task InvokeAsync(HttpContext context)
        {
            if (context.Request.Path != "/api/test")
            {
                await _next(context);
                return;
            }

            string ipAddress =
                context.Connection.RemoteIpAddress?.ToString()
                ?? "unknown";

            bool isBlocked;
            int remainingRequests;
            int resetSeconds;

            lock (_lock)
            {
                DateTime now = DateTime.UtcNow;

                DateTime windowStart = new DateTime(
                    now.Year, now.Month, now.Day,
                    now.Hour, now.Minute, 0,
                    DateTimeKind.Utc);

                if (!_clients.TryGetValue(ipAddress, out var client)
                    || client.WindowStart != windowStart)
                {
                    client = new ClientRequestInfo
                    {
                        RequestCount = 0,
                        WindowStart = windowStart
                    };

                    _clients[ipAddress] = client;
                }

                isBlocked = client.RequestCount >= MaxRequests;

                if (!isBlocked)
                {
                    client.RequestCount++;
                }

                remainingRequests = MaxRequests - client.RequestCount;

                resetSeconds = 60 - now.Second;
            }

            context.Response.Headers["X-RateLimit-Limit"]
                = MaxRequests.ToString();

            context.Response.Headers["X-RateLimit-Remaining"]
                = remainingRequests.ToString();

            context.Response.Headers["X-RateLimit-Reset"]
                = resetSeconds.ToString();

            if (isBlocked)
            {
                context.Response.StatusCode = 429;

                context.Response.Headers["Retry-After"]
                    = resetSeconds.ToString();

                await context.Response.WriteAsync(
                    $"Too many requests! Try again in {resetSeconds} seconds.");

                return;
            }

            await _next(context);
        }
    }
}