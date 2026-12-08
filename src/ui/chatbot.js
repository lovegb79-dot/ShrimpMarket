/**
 * ShrimpMarket — ผู้ช่วยแชตบอทขนาดย่อ (Compact AI Assistant Widget)
 * วางที่มุมขวาล่าง พับเก็บได้ ไม่บังหน้าจอ ใช้ไอคอน SVG เท่านั้น (ห้ามใช้ Emoji)
 * ตอบคำถามเรื่องไซซ์กุ้ง ราคากลางกระทรวงพาณิชย์ วิธีคำนวณต้นทุนถึงมือ และแนะนำการใช้งานเว็บ
 */

import { icon } from './icons.js';
import { queryHistoricalPrices } from '../data/mocPrices.js';

const QUICK_PROMPTS = [
  'ราคาขายกุ้งขาวเริ่มต้นเท่าไร',
  'ไซซ์กุ้ง 30-70 ต่างกันอย่างไร',
  'วิธีคำนวณต้นทุนถึงมือ',
  'วิธีสั่งซื้อและสมัคร Pro',
];

/**
 * สร้างคำตอบอัจฉริยะจากข้อมูลระบบ ShrimpMarket (แสดงเฉพาะราคาขาย ไม่เปิดเผยราคาค้าปลีก/ค้าส่ง)
 */
export function buildAssistantReply(rawText) {
  const q = String(rawText || '').trim().toLowerCase();
  if (!q) return 'พิมพ์คำถามเรื่องไซซ์กุ้ง ราคาขายหน้าฟาร์ม วิธีคำนวณต้นทุนถึงมือ หรือการสมัครสมาชิก Pro ได้เลยครับ';

  if (q.includes('ราคา') || q.includes('กี่บาท')) {
    return 'ราคาขายกุ้งขาวแวนนาไมในตลาดเริ่มต้นประมาณ 118–208 บาท/กก. ตามขนาดไซซ์ (70 ตัว ถึง 30 ตัว/กก.), กุ้งก้ามกราม 310–395 บาท/กก., กุ้งกุลาดำ 265–315 บาท/กก. สามารถเลือกดูและกรองตามไซซ์หรือจังหวัดบนหน้าร้านได้เลยครับ';
  }

  if (q.includes('ไซซ์') || q.includes('ขนาด') || q.includes('30') || q.includes('40') || q.includes('50') || q.includes('60') || q.includes('70')) {
    return 'ไซซ์กุ้ง (ตัว/กก.) ยิ่งตัวเลขน้อย ตัวกุ้งยิ่งใหญ่ครับ: 30–35 ตัว/กก. = จัมโบ้, 40–50 ตัว/กก. = ไซซ์กลางยอดนิยม, 60–80 ตัว/กก. = ไซซ์เล็กคุ้มค่า ส่วนกุ้งก้ามกรามนิยม 12–16 และ 20–25 ตัว/กก. ครับ';
  }

  if (q.includes('ต้นทุน') || q.includes('landed') || q.includes('คำนวณ') || q.includes('ความสด') || q.includes('อุณหภูมิ')) {
    return 'ต้นทุนถึงมือ (Landed Cost) คำนวณจาก: ราคาขายหน้าฟาร์ม + ค่าแรงจับ/คัด/แพ็ก + น้ำแข็ง + กล่องโฟม + ค่าขนส่งห้องเย็น และหัก % สูญเสียระหว่างทาง (2–4.5%) พร้อมแจ้งเตือนความสดเมื่อเดินทางเกิน 6 ชม. หรืออุณหภูมินอกช่วง 2–8°C ครับ';
  }

  if (q.includes('pro') || q.includes('โปร') || q.includes('ชำระเงิน') || q.includes('สมาชิก')) {
    return 'สมาชิก Buyer Pro (490 บาท/เดือน • โปรเดือนแรก 290 บาท) สามารถกดชำระเงินผ่านระบบได้ทันทีด้วย PromptPay QR / บัตรเครดิต / Mobile Banking ในเมนู "อัปเกรดสมาชิก Pro" หลังเข้าสู่ระบบ เพื่อปลดล็อกสั่งซื้อไม่จำกัดและเห็นล็อตล่วงหน้า 30 วันครับ';
  }

  if (q.includes('สั่งซื้อ') || q.includes('rfq') || q.includes('สมัคร') || q.includes('วิธีใช้')) {
    return 'วิธีสั่งซื้อ: 1) กด "ดูสเปก & สั่งจองล็อตนี้" แล้วเข้าสู่ระบบ (หรือกดปุ่มทดสอบด่วน) 2) ระบุจำนวน กก. และดูต้นทุนถึงมือ 3) กดยืนยันส่งคำสั่งซื้อ ระบบจะแจ้งเตือนไปที่ฟาร์มทันที และเมื่อฟาร์มกดรับออเดอร์ ระบบจะแจ้งเตือนกลับมาที่ผู้ซื้อทันทีครับ';
  }

  return 'ขอบคุณที่สอบถามครับ ผมช่วยตอบได้เรื่อง: 1) ราคาขายกุ้งแต่ละชนิด 2) ความหมายไซซ์กุ้ง 30–80 ตัว/กก. 3) วิธีคำนวณต้นทุนถึงมือและเกณฑ์ความสด 2–8°C 4) วิธีสั่งซื้อและชำระเงินสมัครสมาชิก Pro ครับ';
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
