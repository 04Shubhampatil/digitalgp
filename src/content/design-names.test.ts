import { describe, expect, it } from "vitest";
import { designSeed } from "@/lib/banner-seed";
import { FALLBACK_SECTIONS } from "./fallback";
import { designContact, designNames, localizeDesign } from "./design-names";

const tenant = (over: Partial<Parameters<typeof designNames>[0] & object> = {}) => ({
  slug: "test-gp",
  nameEn: "Test Gram Panchayat",
  nameMr: "चाचणी ग्रामपंचायत",
  area: { taluka: { nameEn: "Baramati", nameMr: "बारामती" }, district: { nameEn: "Pune", nameMr: "पुणे" } },
  ...over,
});

describe("designNames", () => {
  it("does nothing for the design's own website", () => {
    expect(designNames(tenant({ slug: "savardari" }))).toBeNull();
    expect(designNames(null)).toBeNull();
  });

  it("names the right village, taluka and district in English and Marathi", () => {
    const names = designNames(tenant());
    const data = {
      title: { en: "Welcome to Savardari", mr: "सवरदरी मध्ये स्वागत" },
      body: { mr: "ग्रामपंचायत सवरदरी निसर्गसंवर्धन... खेड तालुक्यातील वाढत्या क्षेत्रामुळे सवरदरीचे स्वरूप समृद्ध आहे." },
      address: "Gram Panchayat: Savardari, Taluka: Khed, District: Pune",
      list: ["Khed", { x: "सवरदरी" }],
      count: 5,
    };
    const out = localizeDesign(data, names);
    expect(out.title.en).toBe("Welcome to Test Gram Panchayat");
    expect(out.title.mr).toBe("चाचणी ग्रामपंचायत मध्ये स्वागत");
    expect(out.body.mr).toContain("चाचणी ग्रामपंचायत निसर्गसंवर्धन");
    expect(out.body.mr).not.toContain("ग्रामपंचायत चाचणी ग्रामपंचायत");
    expect(out.body.mr).toContain("बारामती तालुक्यातील");
    expect(out.body.mr).toContain("चाचणी ग्रामपंचायतचे स्वरूप");
    expect(out.address).toBe("Gram Panchayat: Test Gram Panchayat, Taluka: Baramati, District: Pune");
    expect(out.list).toEqual(["Baramati", { x: "चाचणी ग्रामपंचायत" }]);
    expect(out.count).toBe(5);
    expect(JSON.stringify(out)).not.toMatch(/Savardari|सवरदरी|Khed|खेड/);
  });

  it("does not turn the Marathi word for village into Khed", () => {
    const out = localizeDesign({ t: "खेडेगाव आणि खेड" }, designNames(tenant()));
    expect(out.t).toBe("खेडेगाव आणि बारामती");
  });

  it("without area names only the village is swapped", () => {
    const out = localizeDesign({ t: "Savardari, Khed" }, designNames(tenant({ area: undefined })));
    expect(out.t).toBe("Test Gram Panchayat, Khed");
  });
});

describe("design text that is translated by lookup", () => {
  it("stays Marathi after the English has the name swapped", () => {
    const out = localizeDesign({ en: "Sarpanch, Gram Panchayat Savardari" }, designNames(tenant())) as { en: string; mr?: string };
    expect(out.en).toBe("Sarpanch, Test Gram Panchayat");
    expect(out.mr).toBe("सरपंच, चाचणी ग्रामपंचायत");
    const live = localizeDesign({ en: "Savardari, Maharashtra" }, designNames(tenant())) as { en: string; mr?: string };
    expect(live.mr).toBe("चाचणी ग्रामपंचायत, महाराष्ट्र");
  });

  it("leaves text that already has its own Marathi alone", () => {
    const out = localizeDesign({ en: "Savardari", mr: "सवरदरी" }, designNames(tenant())) as { en: string; mr?: string };
    expect(out).toEqual({ en: "Test Gram Panchayat", mr: "चाचणी ग्रामपंचायत" });
  });
});

describe("the design's contact details", () => {
  const SAVARDARI = /97676 ?94340|savardarigrampanchayat|410501|४१०५०१/;
  const lines = { en: "Phone number: +919767694340\nEmail id: savardarigrampanchayat@gmail.com" };
  const withContact = (contact: { phone?: string; email?: string }) => designNames(tenant({ settings: { contact } }));

  it("never reach another website, on any page", () => {
    for (const contact of [{}, { phone: "020 1234", email: "office@example.org" }]) {
      expect(JSON.stringify(localizeDesign(FALLBACK_SECTIONS, withContact(contact)))).not.toMatch(SAVARDARI);
    }
  });

  it("stay on the design's own website", () => {
    expect(designContact({ slug: "savardari" })).toBeNull();
    expect(JSON.stringify(FALLBACK_SECTIONS)).toMatch(SAVARDARI);
  });

  it("become the website's own, in English and Marathi", () => {
    const out = localizeDesign(lines, withContact({ phone: "020 1234", email: "office@example.org" })) as { en: string; mr?: string };
    expect(out.en).toBe("Phone number: 020 1234\nEmail id: office@example.org");
    expect(out.mr).toBe("फोन क्रमांक: 020 1234\nई-मेल: office@example.org");
  });

  it("are left out, label and all, when the website has none", () => {
    expect(localizeDesign(lines, withContact({}))).toEqual({ en: "", mr: "" });
    expect(localizeDesign(lines, withContact({ phone: "020 1234" })).en).toBe("Phone number: 020 1234");
    expect(localizeDesign(lines, withContact({ email: "office@example.org" })).en).toBe("Email id: office@example.org");
    expect(localizeDesign({ recipientEmail: "savardarigrampanchayat@gmail.com" }, withContact({})).recipientEmail).toBe("");
  });

  it("point the office map at the website's own village", () => {
    const out = localizeDesign({ u: "https://www.google.com/maps/embed?pb=!1m2!2m1!1sSavardari,+Khed,+Pune" }, withContact({}));
    expect(out.u).toBe("https://www.google.com/maps/embed?pb=!1m2!2m1!1sTest Gram Panchayat,+Baramati,+Pune");
  });

  it("keep a neighbouring village's own address, which may share the PIN code", () => {
    const own = "Main Road, Chakan, 410501";
    expect(localizeDesign({ a: own }, withContact({})).a).toBe(own);
  });

  it("are not prefilled in another website's editor", () => {
    for (const [page, key] of [["contact", "contact-cards"], ["contact", "feedback-form"], ["contact", "volunteer-registration"], ["contact", "office-location"]] as const) {
      const seed = designSeed(page, key, "test-gp");
      expect(seed).toBeDefined();
      expect(JSON.stringify(localizeDesign(seed, designContact({ slug: "test-gp" })))).not.toMatch(SAVARDARI);
    }
  });
});
