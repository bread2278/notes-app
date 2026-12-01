import "server-only";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { weatherStampSchema, type WeatherStamp } from "@/lib/validation";
import { getCurrentWeather } from "@/lib/weather";

/** Longest a note save waits for the weather before saving without a stamp. */
const STAMP_TIMEOUT_MS = 3000;

/**
 * The weather to stamp on a new note: WEATHER_CITY (the widget's city) via the
 * same cached lookup the widget uses, so most notes cost no WeatherAPI call.
 *
 * Returns null on any failure (rate limit, timeout, WeatherAPI or cache error,
 * unexpected data); the caller saves the note without a stamp.
 */
export async function getWeatherStamp(): Promise<WeatherStamp | null> {
  // Same per-IP budget as the widget, so note saves can't be used to hammer
  // WeatherAPI.
  const limit = await rateLimit("weatherByIp", await clientIp());
  if (!limit.success) return null;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), STAMP_TIMEOUT_MS);
  });

  try {
    const result = await Promise.race([getCurrentWeather(), timeout]);
    if (!result?.ok) return null;
    const parsed = weatherStampSchema.safeParse({
      weather_temp_f: result.weather.tempF,
      weather_temp_c: result.weather.tempC,
      weather_condition: result.weather.condition,
      weather_city: result.weather.location,
    });
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
