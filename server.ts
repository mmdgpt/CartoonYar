import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  normalizeExtractedProductionOrder,
  normalizePersianText,
  parseProductionOrderTextFromPdf,
} from './src/utils/pdfExtractor.ts';
import {
  AuthStore,
  type PublicMemberRecord,
  revokeSessionToken,
  signSessionToken,
  verifySessionToken,
} from './server/authStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

async function extractTextViaPdfJs(buffer: Uint8Array): Promise<string> {
  const loadingTask = pdfjsLib.getDocument({
    data: buffer,
    useSystemFonts: true,
    disableFontFace: true,
  });
  const doc = await loadingTask.promise;
  const pagesText: string[] = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    const items: PositionedTextItem[] = [];

    for (const rawItem of content.items) {
      if ('str' in rawItem && rawItem.str.trim()) {
        const transform = Array.isArray(rawItem.transform) ? rawItem.transform : [1, 0, 0, 1, 0, 0];
        items.push({
          str: rawItem.str.trim(),
          x: Number(transform[4]) || 0,
          y: Number(transform[5]) || 0,
          width: Number(rawItem.width) || 0,
        });
      }
    }

    items.sort((a, b) => b.y - a.y || b.x - a.x);
    const rows: PositionedTextItem[][] = [];
    for (const item of items) {
      const lastRow = rows[rows.length - 1];
      if (!lastRow || Math.abs(lastRow[0].y - item.y) > 4) {
        rows.push([item]);
      } else {
        lastRow.push(item);
      }
    }

    const lines = rows.map((row) => {
      const rtlSorted = [...row].sort((a, b) => b.x - a.x);
      let line = '';
      for (let i = 0; i < rtlSorted.length; i += 1) {
        const cur = rtlSorted[i];
        if (i > 0) {
          const prev = rtlSorted[i - 1];
          const gap = prev.x - (cur.x + cur.width);
          line += gap > 14 ? ' | ' : ' ';
        }
        line += cur.str;
      }
      return normalizePersianText(line);
    });

    pagesText.push(lines.filter(Boolean).join('\n'));
  }

  return pagesText.join('\n');
}

const PRODUCTION_ORDER_PDF_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    headerSpecs: {
      type: Type.OBJECT,
      description: 'سربرگ و مشخصات پیش فاکتور (واحد ارسال)',
      properties: {
        orderDate: { type: Type.STRING, description: 'تاریخ دستور تولید / Order Date' },
        productCode: { type: Type.STRING, description: 'کد محصول / Product Code' },
        customerName: { type: Type.STRING, description: 'نام مشتری / Customer Name (NOT shipping address)' },
        cartonName: { type: Type.STRING, description: 'نام کارتن / Carton Name' },
        proformaType: { type: Type.STRING, description: 'نوع پیش فاکتور (مثل رسمی یا غیررسمی) / Proforma Type' },
        proformaNumber: { type: Type.STRING, description: 'شماره پیش فاکتور / Proforma Number' },
        requestedQty: { type: Type.STRING, description: 'تعداد درخواست یا تیراژ / Quantity (NOT shipping cost)' },
        formRequiredDate: { type: Type.STRING, description: 'تاریخ نیاز ثبت شده در فایل / Required Date (if missing return ثبت نشده)' },
        shippingCost: { type: Type.STRING, description: 'هزینه حمل / Shipping Cost (if absent return -)' },
        shippingAddress: { type: Type.STRING, description: 'آدرس حمل / Shipping Address (if absent return -)' },
        contactPhone: { type: Type.STRING, description: 'تلفن رابط / Contact Phone (if absent return -)' },
      },
    },
    sheetSpecs: {
      type: Type.OBJECT,
      description: 'اطلاعات مورد نیاز خط ورق',
      properties: {
        sheetComposition: { type: Type.STRING, description: 'ترکیب ورق (مثل C یا BC یا E) / Sheet Composition' },
        cartonTypeSummary: { type: Type.STRING, description: 'نوع کارتن / Carton Type Summary' },
        layerCount: { type: Type.STRING, description: 'تعداد لایه (مثل 3لایه یا 5لایه) / Layer Count' },
        externalLengthCm: { type: Type.STRING, description: 'طول خارجی کارتن (سانتی‌متر)' },
        externalWidthCm: { type: Type.STRING, description: 'عرض خارجی کارتن (سانتی‌متر)' },
        externalHeightCm: { type: Type.STRING, description: 'ارتفاع خارجی کارتن (سانتی‌متر)' },
        externalSheetCm: { type: Type.STRING, description: 'شیت' },
        dieCutLengthCm: { type: Type.STRING, description: 'طول تیغ به تیغ گسترده (اگر خط تیره بود -)' },
        dieCutWidthCm: { type: Type.STRING, description: 'عرض تیغ به تیغ گسترده (اگر خط تیره بود -)' },
        sheetCount: { type: Type.STRING, description: 'تعداد ورق / Sheet Count' },
        sheetLengthCm: { type: Type.STRING, description: 'طول ورق' },
        sheetWidthCm: { type: Type.STRING, description: 'عرض ورق' },
        topFlapCm: { type: Type.STRING, description: 'لب درب بالا' },
        bottomFlapCm: { type: Type.STRING, description: 'لب درب پایین' },
        fluteType: { type: Type.STRING, description: 'نوع فلوت (مثل C یا B یا E)' },
        layersTable: {
          type: Type.ARRAY,
          description: 'جدول ۵ ستونه به ترتیب: رویه، فلوت E/B، لایه میانی، فلوت C، زیره',
          items: {
            type: Type.OBJECT,
            properties: {
              slotLabel: { type: Type.STRING, description: 'نام ستون: رویه | فلوت E/B | لایه میانی | فلوت C | زیره' },
              paperDescription: { type: Type.STRING, description: 'ترکیب ورق این لایه (یا -)' },
              paperWidthCm: { type: Type.STRING, description: 'عرض کاغذ این لایه (یا -)' },
            },
          },
        },
      },
    },
    conversionSpecs: {
      type: Type.OBJECT,
      description: 'اطلاعات مورد نیاز واحد تبدیل',
      properties: {
        newClicheWarning: { type: Type.STRING, description: 'متن هشدار کلیشه جدید در صورت وجود در PDF / New Cliche Warning' },
        clicheColumns: {
          type: Type.ARRAY,
          description: 'جدول ۵ ستونه کد کلیشه لت اول و رنگ آن',
          items: {
            type: Type.OBJECT,
            properties: {
              columnNumber: { type: Type.INTEGER, description: 'شماره ستون ۱ تا ۵' },
              clicheCode: { type: Type.STRING, description: 'کد کلیشه یا -' },
              colorName: { type: Type.STRING, description: 'نام رنگ یا -' },
            },
          },
        },
        secondLathColumns: {
          type: Type.ARRAY,
          description: 'جدول ۵ ستونه کلیشه لت دوم و رنگ آن',
          items: {
            type: Type.OBJECT,
            properties: {
              columnNumber: { type: Type.INTEGER, description: 'شماره ستون ۱ تا ۵' },
              clicheCode: { type: Type.STRING, description: 'کد کلیشه لت دوم یا -' },
              colorName: { type: Type.STRING, description: 'نام رنگ یا -' },
            },
          },
        },
        dieCode: { type: Type.STRING, description: 'کد قالب یا -' },
        dieType: { type: Type.STRING, description: 'نوع قالب یا -' },
        hasPrint: { type: Type.BOOLEAN, description: 'وضعیت چاپ: true اگر دارد (*) باشد وگرنه false' },
        glueOrStaple: { type: Type.STRING, description: 'دقیقاً یکی از دو مقدار «لب چسب» یا «منگنه»' },
        hasMohammadLogo: { type: Type.BOOLEAN, description: 'لوگو کارتن محمد: true اگر دارد (*) باشد' },
        hasStandardMark: { type: Type.BOOLEAN, description: 'آرم استاندارد: true اگر دارد (*) باشد' },
        hasHandle: { type: Type.BOOLEAN, description: 'دسته: true اگر دارد (*) باشد' },
        hasPunch: { type: Type.BOOLEAN, description: 'پانچ: true اگر دارد (*) باشد' },
      },
    },
    packagingAndFooter: {
      type: Type.OBJECT,
      description: 'مشخصات بسته بندی، توضیحات، امضاها، متراژ و گراماژ پایین برگ',
      properties: {
        unitsPerPack: { type: Type.STRING, description: 'تعداد در بسته' },
        hasPalletizing: { type: Type.BOOLEAN, description: 'پالت کشی: true اگر دارد (*) باشد' },
        notes: { type: Type.STRING, description: 'متن توضیحات یا -' },
        preparedBySignature: { type: Type.STRING, description: 'امضاء تنظیم کننده یا -' },
        approvedBySignature: { type: Type.STRING, description: 'امضا تایید کننده یا -' },
        totalAreaM2: { type: Type.STRING, description: 'متراژ پایین برگ / Total Area' },
        totalGsm: { type: Type.STRING, description: 'گراماژ پایین برگ / Total GSM' },
      },
    },
  },
};

const EXTRACTION_PROMPT =
  'این فایل یک «دستور تولید» کارتن‌سازی به زبان فارسی است. تمام بخش‌های آن را با دقت کامل و بدون حدس زدن در قالب JSON مطابق اسکیما استخراج کن: ۱) سربرگ و مشخصات پیش‌فاکتور واحد ارسال (تاریخ دستور تولید، کد محصول، نوع و شماره پیش فاکتور، نام مشتری، نام کارتن، تعداد درخواست، تاریخ نیاز ثبت‌شده در فایل، هزینه حمل، آدرس حمل، تلفن رابط). ۲) اطلاعات خط ورق (ترکیب ورق، نوع کارتن، تعداد لایه، ابعاد خارجی طول/عرض/ارتفاع/شیت، ابعاد تیغ به تیغ گسترده طول/عرض، تعداد ورق، ابعاد ورق طول/عرض، لب درب بالا و پایین، نوع فلوت، و جدول ۵ ستونه رویه، فلوت E/B، لایه میانی، فلوت C، زیره شامل ترکیب ورق و عرض کاغذ). ۳) اطلاعات واحد تبدیل (باکس هشدار کلیشه جدید در صورت وجود، جدول ۵ ستونه کلیشه لت اول شامل کد کلیشه و رنگ، کد و نوع قالب، جدول ۵ ستونه کلیشه لت دوم و رنگ، و جدول ۶ گانه وضعیت چاپ، لب چسب/منگنه، لوگو کارتن محمد، آرم استاندارد، دسته، پانچ). ۴) مشخصات بسته‌بندی، تعداد در بسته، پالت کشی، توضیحات، امضاء تنظیم کننده، امضا تایید کننده، متراژ و گراماژ پایین برگ.';

function parseGeminiJsonOutput(rawText: string | undefined) {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error('EMPTY_AI_RESPONSE');
  }
  const parsed = JSON.parse(cleaned);
  return normalizeExtractedProductionOrder(parsed);
}

async function extractViaGeminiFromText(textContent: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const textResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `${EXTRACTION_PROMPT}\n\nداده‌های متنی/جدولی فایل:\n${textContent}`,
    config: {
      systemInstruction:
        'You are a precision document data extractor for Iranian corrugated carton Production Order (دستور تولید) spreadsheets and PDFs. Extract every field into the JSON schema accurately without fabricating missing values.',
      responseMimeType: 'application/json',
      responseSchema: PRODUCTION_ORDER_PDF_SCHEMA,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });
  return parseGeminiJsonOutput(textResponse.text);
}

async function extractViaGemini(base64Pdf: string, extractedTextHint?: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: base64Pdf,
            },
          },
          {
            text: EXTRACTION_PROMPT,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a precision document data extractor for Iranian corrugated carton Production Order (دستور تولید) PDFs. Extract every printed field, checkbox/star mark, table row, and signature accurately without fabricating missing values.',
        responseMimeType: 'application/json',
        responseSchema: PRODUCTION_ORDER_PDF_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return parseGeminiJsonOutput(response.text);
  } catch (inlineErr) {
    if (extractedTextHint && extractedTextHint.trim().length >= 30) {
      return extractViaGeminiFromText(extractedTextHint);
    }
    throw inlineErr;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  const authStore = new AuthStore(__dirname);

  const extractBearerToken = (req: express.Request): string => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return '';
    return header.slice(7).trim();
  };

  const authenticateRequest = (req: express.Request): PublicMemberRecord | null => {
    const token = extractBearerToken(req);
    const payload = verifySessionToken(token);
    if (!payload) return null;
    return authStore.resolveUserById(payload.sub);
  };

  const canManageMembers = (user: PublicMemberRecord): boolean => {
    return user.role === 'admin' || user.permissions.includes('member_management');
  };

  const canManageBackup = (user: PublicMemberRecord): boolean => {
    return user.role === 'admin' || user.permissions.includes('system_backup');
  };

  app.get('/api/auth/status', (_req, res) => {
    res.json({
      needsAdminSetup: authStore.needsAdminSetup(),
      envAdminConfigured: authStore.isEnvAdminConfigured(),
    });
  });

  app.post('/api/auth/setup-admin', (req, res) => {
    const body = req.body as { username?: string; password?: string; fullName?: string };
    const result = authStore.claimInitialAdmin({
      username: typeof body?.username === 'string' ? body.username : '',
      password: typeof body?.password === 'string' ? body.password : '',
      fullName: typeof body?.fullName === 'string' ? body.fullName : '',
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const token = signSessionToken(result.user);
    res.status(201).json({ token, user: result.user });
  });

  app.post('/api/auth/login', (req, res) => {
    if (authStore.needsAdminSetup()) {
      res.status(409).json({
        error: 'ابتدا باید حساب مدیر سامانه را راه‌اندازی کنید.',
        needsAdminSetup: true,
      });
      return;
    }

    const body = req.body as { username?: string; password?: string };
    const result = authStore.authenticate(
      typeof body?.username === 'string' ? body.username : '',
      typeof body?.password === 'string' ? body.password : ''
    );

    if (!result.ok) {
      res.status(401).json({ error: result.error });
      return;
    }

    const token = signSessionToken(result.user);
    res.json({ token, user: result.user });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = authenticateRequest(req);
    if (!user) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً دوباره وارد شوید.' });
      return;
    }
    res.json({ user });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      revokeSessionToken(token);
    }
    res.json({ ok: true });
  });

  app.get('/api/members', (req, res) => {
    const user = authenticateRequest(req);
    if (!user) {
      res.status(401).json({ error: 'لطفاً ابتدا وارد سامانه شوید.' });
      return;
    }
    if (!canManageMembers(user)) {
      res.status(403).json({ error: 'شما مجوز دسترسی به مدیریت اعضا را ندارید.' });
      return;
    }
    res.json({ members: authStore.listMembers() });
  });

  app.post('/api/members', (req, res) => {
    const user = authenticateRequest(req);
    if (!user) {
      res.status(401).json({ error: 'لطفاً ابتدا وارد سامانه شوید.' });
      return;
    }
    if (!canManageMembers(user)) {
      res.status(403).json({ error: 'شما مجوز ایجاد عضو جدید را ندارید.' });
      return;
    }

    const body = req.body as {
      username?: string;
      password?: string;
      fullName?: string;
      permissions?: unknown;
      isActive?: boolean;
    };

    const result = authStore.createMember({
      username: typeof body?.username === 'string' ? body.username : '',
      password: typeof body?.password === 'string' ? body.password : '',
      fullName: typeof body?.fullName === 'string' ? body.fullName : '',
      permissions: body?.permissions,
      isActive: typeof body?.isActive === 'boolean' ? body.isActive : true,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({ member: result.member });
  });

  app.put('/api/members/:id', (req, res) => {
    const user = authenticateRequest(req);
    if (!user) {
      res.status(401).json({ error: 'لطفاً ابتدا وارد سامانه شوید.' });
      return;
    }
    if (!canManageMembers(user)) {
      res.status(403).json({ error: 'شما مجوز ویرایش اعضا را ندارید.' });
      return;
    }

    const body = req.body as {
      username?: string;
      password?: string;
      fullName?: string;
      permissions?: unknown;
      isActive?: boolean;
    };

    const result = authStore.updateMember(
      req.params.id,
      {
        username: typeof body?.username === 'string' ? body.username : undefined,
        password: typeof body?.password === 'string' ? body.password : undefined,
        fullName: typeof body?.fullName === 'string' ? body.fullName : undefined,
        permissions: body?.permissions,
        isActive: typeof body?.isActive === 'boolean' ? body.isActive : undefined,
      },
      user.role
    );

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({ member: result.member });
  });

  app.delete('/api/members/:id', (req, res) => {
    const user = authenticateRequest(req);
    if (!user) {
      res.status(401).json({ error: 'لطفاً ابتدا وارد سامانه شوید.' });
      return;
    }
    if (!canManageMembers(user)) {
      res.status(403).json({ error: 'شما مجوز حذف اعضا را ندارید.' });
      return;
    }

    const result = authStore.deleteMember(req.params.id, user.id);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({ ok: true });
  });

  app.get('/api/admin/backup/members', (req, res) => {
    const user = authenticateRequest(req);
    if (!user) {
      res.status(401).json({ error: 'لطفاً ابتدا وارد سامانه شوید.' });
      return;
    }
    if (!canManageBackup(user)) {
      res.status(403).json({ error: 'شما مجوز دسترسی به پشتیبان‌گیری اطلاعات سامانه را ندارید.' });
      return;
    }
    res.json({ members: authStore.listMembers() });
  });

  app.post('/api/admin/backup/members/restore', (req, res) => {
    const user = authenticateRequest(req);
    if (!user) {
      res.status(401).json({ error: 'لطفاً ابتدا وارد سامانه شوید.' });
      return;
    }
    if (!canManageBackup(user)) {
      res.status(403).json({ error: 'شما مجوز بازیابی پشتیبان سامانه را ندارید.' });
      return;
    }

    const body = req.body as { members?: unknown };
    const result = authStore.restoreMemberProfiles(body?.members, user.role);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({
      updatedCount: result.updatedCount,
      unmatchedUsernames: result.unmatchedUsernames,
      members: result.members,
    });
  });

  app.post('/api/extract-production-order-pdf', async (req, res) => {
    const user = authenticateRequest(req);
    if (!user) {
      res.status(401).json({ error: 'لطفاً ابتدا وارد سامانه شوید.' });
      return;
    }
    if (!user.permissions.includes('production_planning') && user.role !== 'admin') {
      res.status(403).json({ error: 'شما مجوز دسترسی به بخش برنامه ریزی تولید را ندارید.' });
      return;
    }
    try {
      const body = req.body as { base64Pdf?: string; fileName?: string };
      const base64Pdf = typeof body?.base64Pdf === 'string' ? body.base64Pdf.trim() : '';

      if (!base64Pdf) {
        res.status(400).json({ error: 'فایل PDF ارسال نشده است.' });
        return;
      }

      const rawBase64 = base64Pdf.includes(',') ? base64Pdf.split(',')[1] ?? '' : base64Pdf;
      const pdfBytes = Uint8Array.from(Buffer.from(rawBase64, 'base64'));

      if (pdfBytes.length < 16) {
        res.status(400).json({ error: 'فایل PDF انتخاب‌شده معتبر نیست یا خالی است.' });
        return;
      }

      let extractedPdfText = '';
      try {
        extractedPdfText = await extractTextViaPdfJs(pdfBytes);
      } catch (pdfReadErr) {
        console.warn('pdfjs pre-extract warning:', pdfReadErr);
      }

      const hasValidKey =
        Boolean(process.env.GEMINI_API_KEY) && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY';

      if (hasValidKey) {
        try {
          const data = await extractViaGemini(rawBase64, extractedPdfText);
          res.json({ method: 'gemini', data });
          return;
        } catch (aiErr) {
          const aiErrorMessage = aiErr instanceof Error ? aiErr.message : String(aiErr);
          console.error('Gemini PDF extraction error:', aiErrorMessage);

          if (extractedPdfText) {
            const parsedTextData = parseProductionOrderTextFromPdf(extractedPdfText);
            if (parsedTextData) {
              res.json({ method: 'pdfjs-text', data: parsedTextData });
              return;
            }
          }

          const isKeyError =
            aiErrorMessage.includes('API_KEY_INVALID') ||
            aiErrorMessage.includes('PERMISSION_DENIED') ||
            aiErrorMessage.includes('403');
          const isQuotaError = aiErrorMessage.includes('RESOURCE_EXHAUSTED') || aiErrorMessage.includes('429');

          res.status(502).json({
            error: isKeyError
              ? 'کلید سرویس هوش مصنوعی نامعتبر یا غیرفعال است. لطفاً کلید GEMINI_API_KEY را در Settings > Secrets بررسی کنید.'
              : isQuotaError
                ? 'سقف درخواست سرویس هوش مصنوعی تکمیل شده است (429). لطفاً لحظاتی بعد دوباره تلاش کنید.'
                : 'استخراج اطلاعات PDF دستور تولید با سرویس هوش مصنوعی با خطا مواجه شد. لطفاً کلید API را در Settings > Secrets بررسی کنید یا از فایل PDF با متن قابل خواندن استفاده نمایید.',
            details: aiErrorMessage.slice(0, 300),
          });
          return;
        }
      }

      if (extractedPdfText) {
        const parsedTextData = parseProductionOrderTextFromPdf(extractedPdfText);
        if (parsedTextData) {
          res.json({ method: 'pdfjs-text', data: parsedTextData });
          return;
        }
      }

      res.status(422).json({
        error:
          'فایل PDF دارای متن قابل استخراج مطابق فرم «دستور تولید» نیست یا به‌صورت تصویر اسکن‌شده است. برای پردازش این فایل، تنظیم کلید GEMINI_API_KEY در پنل Settings > Secrets ضروری است یا می‌توانید از دکمه «بارگذاری نمونه دستور تولید» استفاده کنید.',
      });
    } catch (err) {
      console.error('Unexpected extract-production-order-pdf error:', err);
      res.status(500).json({ error: 'خطای داخلی سرور هنگام پردازش فایل PDF رخ داد.' });
    }
  });

  app.post('/api/extract-production-order-text', async (req, res) => {
    const user = authenticateRequest(req);
    if (!user) {
      res.status(401).json({ error: 'لطفاً ابتدا وارد سامانه شوید.' });
      return;
    }
    if (!user.permissions.includes('production_planning') && user.role !== 'admin') {
      res.status(403).json({ error: 'شما مجوز دسترسی به بخش برنامه ریزی تولید را ندارید.' });
      return;
    }
    try {
      const body = req.body as { textContent?: string };
      const textContent = typeof body?.textContent === 'string' ? body.textContent.trim() : '';

      if (textContent.length < 15) {
        res.status(400).json({ error: 'فایل اکسل خالی است یا داده کافی ندارد.' });
        return;
      }

      const deterministic = parseProductionOrderTextFromPdf(textContent);
      if (deterministic) {
        res.json({ method: 'excel-text', data: deterministic });
        return;
      }

      const hasValidKey =
        Boolean(process.env.GEMINI_API_KEY) && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY';
      if (hasValidKey) {
        try {
          const data = await extractViaGeminiFromText(textContent);
          res.json({ method: 'gemini', data });
          return;
        } catch (aiErr) {
          const msg = aiErr instanceof Error ? aiErr.message : String(aiErr);
          console.error('Gemini Excel text fallback error:', msg);
        }
      }

      res.status(422).json({
        error:
          'ساختار جدول اکسل با عنوان‌های استاندارد «دستور تولید» مطابقت نداشت. می‌توانید «دانلود نمونه اکسل» را دریافت کرده و بر اساس همان ستون‌ها فایل را بارگذاری کنید.',
      });
    } catch (err) {
      console.error('Unexpected extract-production-order-text error:', err);
      res.status(500).json({ error: 'خطا در پردازش داده‌های فایل اکسل.' });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
