
const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();

const normalizedApiUrl = configuredApiUrl
  ? configuredApiUrl.replace(/\/+$/, "")
  : "";

export const apiBaseUrl = !normalizedApiUrl
  ? "/api"
  : /\/api$/i.test(normalizedApiUrl)
    ? normalizedApiUrl
    : `${normalizedApiUrl}/api`;
