const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();

export const apiBaseUrl = configuredApiUrl ? configuredApiUrl.replace(/\/+$/, "") : "/api";
