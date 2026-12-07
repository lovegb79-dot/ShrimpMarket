/**
 * ShrimpMarket — ผู้ช่วยแชตบอทขนาดย่อ (Compact AI Assistant Widget)
 * วางที่มุมขวาล่าง พับเก็บได้ ไม่บังหน้าจอ ใช้ไอคอน SVG เท่านั้น (ห้ามใช้ Emoji)
 * ตอบคำถามเรื่องไซซ์กุ้ง ราคากลางกระทรวงพาณิชย์ วิธีคำนวณต้นทุนถึงมือ และแนะนำการใช้งานเว็บ
 */

import { icon } from './icons.js';
import { queryHistoricalPrices } from '../data/mocPrices.js';

const QUICK_PROMPTS = [
  'ราคากลางกุ้งขาวล่าสุด',
  'ไซซ์กุ้ง 30-70 ต่างกันอย่างไร',
  'วิธีคำนวณต้นทุนถึงมือ',
  'วิธีสั่งซื้อล็อตกุ้ง',
];

/**
 * สร้างคำตอบอัจฉริยะจากฐานข้อมูลราคากลางและกฎของระบบ ShrimpMarket
 */
export function buildAssistantReply(rawText) {
  const q = String(rawText || '').trim().toLowerCase();
  if (!q) return 'พิมพ์คำถามเรื่องไซซ์กุ้ง ราคากลางกระทรวงพาณิชย์ หรือการคำนวณต้นทุนถึงมือได้เลยครับ';

  if (q.includes('ราคา') || q.includes('กลาง') || q.includes('พาณิชย์') || q.includes('ค้าส่ง') || q.includes('ค้าปลีก')) {
    const { series } = queryHistoricalPrices({ speciesId: 'whiteleg', period: 'yearly', year: '2026' });
    const summary = series
      .slice(0, 4)
      .map((s) => `${s.sizeLabel}: ค้าส่ง ${s.latestWholesale} บ. / ค้าปลีก ${s.latestRetail} บ.`)
      .join(' | ');
    return `ราคากลางกุ้งขาวปี 2026 (อ้างอิงกรมการค้าภายใน กระทรวงพาณิชย์): ${summary} สามารถเลื่อนดูกราฟย้อนหลังรายเดือน/ไตรมาส/รายปีได้ที่ส่วน "แนวโน้มราคาตลาดย้อนหลัง" ครับ`;
  }

  if (q.includes('ไซซ์') || q.includes('ขนาด') || q.includes('30') || q.includes('40') || q.includes('50') || q.includes('60') || q.includes('70')) {
    return 'ไซซ์กุ้ง (ตัว/กก.) ยิ่งตัวเลขน้อย ตัวกุ้งยิ่งใหญ่ครับ: 30 ตัว/กก. = จัมโบ้ (ร้านอาหารพรีเมียม), 40–50 ตัว/กก. = ไซซ์กลางยอดนิยม, 60–70 ตัว/กก. = ไซซ์เล็กเหมาะสำหรับบุฟเฟ่ต์และแปรรูป ส่วนกุ้งก้ามกรามนิยม 15–16 และ 20–25 ตัว/กก. ครับ';
  }

  if (q.includes('ต้นทุน') || q.includes('landed') || q.includes('คำนวณ') || q.includes('ความสด') || q.includes('อุณหภูมิ')) {
    return 'ต้นทุนถึงมือ (Landed Cost) คำนวณจาก: ราคาหน้าฟาร์ม + ค่าแรงจับ/คัด/แพ็ก + น้ำแข็ง (สัดส่วน 1:1 ถึง 1:1.5) + กล่องโฟม/ลัง + ค่าขนส่งห้องเย็น และหัก % สูญเสียระหว่างทาง (2–4.5%) พร้อมแจ้งเตือนความสดเมื่อเดินทางเกิน 6 ชม. หรืออุณหภูมินอกช่วง 2–8°C ครับ (เข้าสู่ระบบเพื่อใช้งานเครื่องคำนวณเต็มรูปแบบ)';
  }

  if (q.includes('สั่งซื้อ') || q.includes('rfq') || q.includes('สมัคร') || q.includes('วิธีใช้') || q.includes('จ่ายเงิน')) {
    return 'ShrimpMarket ไม่มีตะกร้าสินค้าและไม่ตัดบัตรออนไลน์ครับ วิธีใช้งาน: 1) กด "ดูรายละเอียด / สั่งซื้อ" และสมัคร/เข้าสู่ระบบ (รหัสผ่าน 6 ตัวขึ้นไป) 2) คำนวณต้นทุนถึงมือของล็อตที่ต้องการ 3) กดยืนยันส่งคำสั่งซื้อ ระบบจะหักยอดจองและส่งแจ้งเตือน Real-time ไปที่ฟาร์มทันทีครับ';
  }

  if (q.includes('คนงาน') || q.includes('ขนส่ง') || q.includes('รถห้องเย็น')) {
    return 'หลังจากเข้าสู่ระบบ ฟาร์มสามารถจองทีมคนงานจับ-คัด-แพ็ก และเรียกรถขนส่งห้องเย็น (คุมอุณหภูมิ 2–4°C) เข้ากับล็อตกุ้งได้โดยตรง พร้อมติดตามสถานะและอุณหภูมิแบบ Step-by-Step ครับ';
  }

  return 'ขอบคุณที่สอบถามครับ ผมช่วยตอบได้เรื่อง: 1) ราคากลางกุ้งกระทรวงพาณิชย์ (ค้าปลีก vs ค้าส่ง) 2) ความหมายไซซ์กุ้ง 30–70 ตัว/กก. 3) วิธีคำนวณต้นทุนถึงมือและเกณฑ์ความสด 2–8°C 4) ขั้นตอนการสั่งซื้อและติดตามสถานะครับ';
}

/**
 * เรนเดอร์วิดเจ็ตผู้ช่วยแชตบอทขนาดย่อที่มุมขวาล่าง
 */
export function renderChatbotWidget(chatState) {
  const isOpen = Boolean(chatState?.open);
  const messages = Array.isArray(chatState?.messages) && chatState.messages.length
    ? chatState.messages
    : [
        {
          sender: 'bot',
          text: 'สวัสดีครับ ผู้ช่วย ShrimpMarket ยินดีให้บริการ สอบถามเรื่องไซซ์กุ้ง ราคากลางกระทรวงพาณิชย์ หรือวิธีคำนวณต้นทุนถึงมือได้เลยครับ',
        },
      ];

  const msgsHtml = messages
    .map(
      (m) => `
      <div class="chat-msg ${m.sender === 'user' ? 'chat-msg--user' : 'chat-msg--bot'}">
        ${m.text}
      </div>`
    )
    .join('');

  const quickChipsHtml = QUICK_PROMPTS.map(
    (p) => `<button type="button" class="chat-chip" data-action="chat-quick" data-prompt="${p}">${p}</button>`
  ).join('');

  return `
    <div class="chatbot-dock" aria-label="ผู้ช่วยอัจฉริยะ ShrimpMarket">
      ${
        isOpen
          ? `
        <div class="chatbot-panel" role="dialog" aria-label="ผู้ช่วย ShrimpMarket">
          <div class="chatbot-panel__head">
            <div style="display:flex; align-items:center; gap:8px;">
              <span class="chatbot-avatar">${icon('sparkles', 15)}</span>
              <div>
                <div style="font-weight:800; font-size:0.86rem;">ผู้ช่วย ShrimpMarket</div>
                <div style="font-size:0.72rem; opacity:0.82;">ถามไซซ์กุ้ง • ราคากลาง • ต้นทุนถึงมือ</div>
              </div>
            </div>
            <button type="button" class="chatbot-close" data-action="toggle-chat" aria-label="พับหน้าต่างแชต">
              ${icon('x', 16)}
            </button>
          </div>
          <div class="chatbot-panel__body" id="chatbotMessages">
            ${msgsHtml}
          </div>
          <div class="chatbot-chips">${quickChipsHtml}</div>
          <form id="chatbotForm" class="chatbot-panel__form">
            <input id="chatbotInput" class="chatbot-input" type="text" placeholder="พิมพ์คำถาม เช่น ราคากลางกุ้งขาว..." autocomplete="off" required />
            <button type="submit" class="chatbot-send" aria-label="ส่งข้อความ">${icon('send', 15)}</button>
          </form>
        </div>`
          : ''
      }
      <button type="button" class="chatbot-fab" data-action="toggle-chat" aria-label="เปิดผู้ช่วย ShrimpMarket" title="ผู้ช่วย ShrimpMarket">
        ${icon(isOpen ? 'x' : 'message-square', 20)}
      </button>
    </div>
  `;
}
