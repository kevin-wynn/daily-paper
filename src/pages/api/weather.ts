import type { APIRoute } from "astro";

export const GET: APIRoute = async ({ url }) => {
  const lat = url.searchParams.get("lat") ?? "40.7128";
  const lon = url.searchParams.get("lon") ?? "-74.0060";

  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weathercode,windspeed_10m&temperature_unit=fahrenheit&windspeed_unit=mph&timezone=auto`
    );
    const data = await res.json() as {
      current: {
        temperature_2m: number;
        weathercode: number;
        windspeed_10m: number;
      };
      current_units: {
        temperature_2m: string;
        windspeed_10m: string;
      };
    };

    const code = data.current.weathercode;
    const condition = weatherCodeToCondition(code);

    return new Response(
      JSON.stringify({
        ok: true,
        temp: Math.round(data.current.temperature_2m),
        unit: "°F",
        condition,
        wind: Math.round(data.current.windspeed_10m),
        windUnit: "mph",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};

function weatherCodeToCondition(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 2) return "Partly Cloudy";
  if (code === 3) return "Overcast";
  if (code <= 49) return "Foggy";
  if (code <= 59) return "Drizzle";
  if (code <= 69) return "Rain";
  if (code <= 79) return "Snow";
  if (code <= 82) return "Showers";
  if (code <= 84) return "Snow Showers";
  if (code <= 99) return "Thunderstorm";
  return "Unknown";
}
