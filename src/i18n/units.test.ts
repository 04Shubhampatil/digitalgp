import { describe, expect, it } from "vitest";
import { websiteTitle } from "./text";
import { localizeClock, localizeUnits, localizeWeather, marathiCondition, marathiPlace } from "./units";

describe("localizeUnits", () => {
  it("translates the unit after a number and keeps the digits", () => {
    expect(localizeUnits("6.5 km / 8 km", "mr")).toBe("6.5 किमी / 8 किमी");
    expect(localizeUnits("₹3.10 Cr", "mr")).toBe("₹3.10 कोटी");
    expect(localizeUnits("₹0.95Cr", "mr")).toBe("₹0.95 कोटी");
    expect(localizeUnits("₹4.50 L", "mr")).toBe("₹4.50 लाख");
    expect(localizeUnits("1.2 Ton", "mr")).toBe("1.2 टन");
  });

  it("leaves English, plain figures and other text alone", () => {
    expect(localizeUnits("22 km", "en")).toBe("22 km");
    expect(localizeUnits("2,857", "mr")).toBe("2,857");
    expect(localizeUnits("500 L", "mr")).toBe("500 L");
    expect(localizeUnits("Ward 3 Lane", "mr")).toBe("Ward 3 Lane");
    expect(localizeUnits(undefined, "mr")).toBe("");
  });
});

describe("clock and weather text", () => {
  it("puts the Marathi part of the day before the time", () => {
    expect(localizeClock("१५ मे, २०२४, ०८:३० AM", "mr")).toBe("१५ मे, २०२४, सकाळी ०८:३०");
    expect(localizeClock("12:15 PM", "mr")).toBe("दुपारी 12:15");
    expect(localizeClock("6:11 PM", "mr")).toBe("सायं. 6:11");
    expect(localizeClock("6:11 PM", "en")).toBe("6:11 PM");
  });

  it("translates wind, visibility and sun times", () => {
    expect(localizeWeather("13 km/h W", "mr")).toBe("१३ किमी/तास प");
    expect(localizeWeather("18 km/hr NW", "mr")).toBe("१८ किमी/तास वायव्य");
    expect(localizeWeather("9 km/h WSW", "mr")).toBe("९ किमी/तास प-नैऋत्य");
    expect(localizeWeather("7:06 AM", "mr")).toBe("सकाळी ७:०६");
  });

  it("knows the conditions of the weather services", () => {
    expect(marathiCondition("Clear Sky")).toBe("निरभ्र आकाश");
    expect(marathiCondition({ en: "Partly Cloudy", mr: "ढग" })).toBe("ढग");
    expect(marathiCondition("Raining frogs")).toBeNull();
  });
});

describe("marathiPlace", () => {
  const known = [{ nameEn: "Ganeshwadi", nameMr: "गणेशवाडी" }, { nameEn: "Khed", nameMr: "खेड" }];

  it("builds the place from the website's own names", () => {
    expect(marathiPlace("Ganeshwadi, Maharashtra", known)).toBe("गणेशवाडी, महाराष्ट्र");
    expect(marathiPlace("ganeshwadi, Khed", known)).toBe("गणेशवाडी, खेड");
  });

  it("never returns a half-translated place", () => {
    expect(marathiPlace("Ganeshwadi, Atlantis", known)).toBeNull();
    expect(marathiPlace("", known)).toBeNull();
  });
});

describe("websiteTitle", () => {
  it("names the website in the language of the UI without repeating Gram Panchayat", () => {
    expect(websiteTitle({ nameEn: "Savardari", nameMr: "सवरदरी" }, "mr")).toBe("ग्रामपंचायत सवरदरी");
    expect(websiteTitle({ nameEn: "Savardari", nameMr: "सवरदरी" }, "en")).toBe("Savardari Gram Panchayat");
    expect(websiteTitle({ nameEn: "Gram Panchayat Test", nameMr: "ग्रामपंचायत चाचणी" }, "mr")).toBe("ग्रामपंचायत चाचणी");
    expect(websiteTitle({ nameEn: "Gram Panchayat Test", nameMr: "" }, "mr")).toBe("Gram Panchayat Test");
  });
});
