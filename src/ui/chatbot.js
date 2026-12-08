/**
 * ShrimpMarket — ผู้ช่วยแชตบอทขนาดย่อ (Compact AI Assistant Widget)
 * วางที่มุมขวาล่าง พับเก็บได้ ไม่บังหน้าจอ ใช้ไอคอน SVG เท่านั้น (ห้ามใช้ Emoji เด็ดขาด)
 * ตอบคำถามเรื่องไซซ์กุ้ง ราคากลางกระทรวงพาณิชย์ (ค้าส่ง/ค้าปลีก mex.moc.go.th)
 * ขนส่งแช่เย็น 2–8°C / แช่แข็ง -18°C การสมัครงานทีมคนงาน และวิธีติดต่อซื้อขายผ่าน LINE OA / โทรศัพท์
 */

import { icon } from './icons.js';
import { queryHistoricalPrices } from '../data/mocPrices.js';

const QUICK_PROMPTS = [
  'ราคากลางกุ้งขาว ก.พาณิชย์',
  'ขนส่งแช่เย็น vs แช่แข็งต่างกันอย่างไร',
  'วิธีสมัครงานทีมจับ-คัด-แพ็ก',
  'วิธีสั่งซื้อและอัปเกรด Pro',
];

/**
 * สร้างคำตอบอัจฉริยะจากข้อมูลระบบ ShrimpMarket (ไม่มีระบบตัดบัตรออนไลน์ในเว็บ)
 */
export function buildAssistantReply(rawText) {
  const q = String(rawText || '').trim().toLowerCase();
  if (!q) {
    return 'พิมพ์คำถามเรื่องราคากลางกระทรวงพาณิชย์ ไซซ์กุ้ง ขนส่งแช่เย็น/แช่แข็ง วิธีสมัครงานทีมจับ-คัด-แพ็ก หรือการติดต่อฟาร์มได้เลยครับ';
  }

  if (q.includes('ราคา') || q.includes('กี่บาท') || q.includes('พาณิชย์') || q.includes('moc')) {
    const whiteleg = queryHistoricalPrices({ speciesId: 'whiteleg', period: 'yearly', year: '2026' });
    const topSeries = whiteleg.series.slice(0, 3);
    const summary = topSeries
      .map((s) => `${s.sizeLabel}: ค้าส่ง ~${s.latestWholesale} / ค้าปลีก ~${s.latestRetail} บ./กก.`)
      .join(' | ');
    return `ราคากลางกุ้งขาวแวนนาไมอ้างอิงกรมการค้าภายใน กระทรวงพาณิชย์ (mex.moc.go.th): ${summary} ส่วนราคาขายหน้าฟาร์มบนตลาดเริ่มต้น 118–208 บาท/กก. สามารถดูกราฟย้อนหลังและตารางเทียบราคาได้ในหน้าเว็บเลยครับ`;
  }

  if (q.includes('สมัครงาน') || q.includes('คนงาน') || q.includes('จับ') || q.includes('คัด') || q.includes('แพ็ก')) {
    return 'หากมีทีมจับกุ้ง คัดไซซ์ หรือแพ็กสินค้า สามารถกดปุ่ม "สมัครงานทีมจับ-คัด-แพ็ก" ที่แถบด้านบนหน้าแรก กรอกชื่อทีม ทักษะ จังหวัด อำเภอ และเรทค่าแรง ระบบจะบันทึกลงฐานข้อมูลเพื่อให้ฟาร์มค้นหาและจองงานได้ทันทีครับ';
  }

  if (q.includes('แช่เย็น') || q.includes('แช่แข็ง') || q.includes('ขนส่ง') || q.includes('ต้นทุน') || q.includes('landed') || q.includes('คำนวณ') || q.includes('ความสด') || q.includes('อุณหภูมิ')) {
    return 'ระบบรองรับขนส่ง 2 แบบ: 1) แช่เย็น (Chilled 2–8°C) คงความสดหน้าบ่อ มีเตือนความสดเมื่อเดินทางเกิน 6 ชม. 2) แช่แข็ง (Frozen -18°C) สำหรับส่งระยะไกลทั่วประเทศไม่ติดเกณฑ์ 6 ชม. โดยคำนวณต้นทุนถึงมือรวมค่าจับ คัด แพ็ก น้ำแข็ง/เยือกแข็ง กล่อง และค่าขนส่งครบถ้วนครับ';
  }

  if (q.includes('ไซซ์') || q.includes('ขนาด') || q.includes('30') || q.includes('40') || q.includes('50') || q.includes('60') || q.includes('70')) {
    return 'ไซซ์กุ้ง (ตัว/กก.) ยิ่งตัวเลขน้อย ตัวกุ้งยิ่งใหญ่ครับ: 30–35 ตัว/กก. = จัมโบ้, 40–50 ตัว/กก. = ไซซ์กลางยอดนิยม, 60–80 ตัว/กก. = ไซซ์เล็กคุ้มค่า ส่วนกุ้งก้ามกรามนิยม 12–16 และ 20–25 ตัว/กก. ครับ';
  }

  if (q.includes('pro') || q.includes('โปร') || q.includes('ชำระเงิน') || q.includes('สมาชิก') || q.includes('บัตร')) {
    return 'แพลตฟอร์มไม่มีระบบตัดบัตรหรือชำระเงินออนไลน์ในเว็บครับ สำหรับสมาชิก Buyer Pro (เดือนแรก 290 บาท เดือนถัดไป 490 บาท) สามารถกด "แจ้งความประสงค์อัปเกรด Buyer Pro" ในเมนูสมาชิก แล้วติดต่อทีมแอดมินผ่าน LINE OA (@shrimpmarket_oa) หรือโทร 02-000-1122 เพื่อเปิดสิทธิ์นอกระบบได้ทันทีครับ';
  }

  if (q.includes('สั่งซื้อ') || q.includes('rfq') || q.includes('สมัคร') || q.includes('วิธีใช้')) {
    return 'วิธีสั่งซื้อ: 1) กด "ดูสเปก & สั่งจองล็อตนี้" แล้วเข้าสู่ระบบ 2) เลือกจำนวน กก. และประเภทขนส่ง (แช่เย็น 2–8°C หรือแช่แข็ง -18°C) พร้อมดูต้นทุนถึงมือ 3) กดส่งคำสั่งซื้อ/RFQ แล้วเจรจาและชำระเงินนอกระบบผ่าน LINE OA หรือโทรศัพท์โดยตรงกับฟาร์มครับ';
  }

  return 'ขอบคุณที่สอบถามครับ ผมช่วยตอบได้เรื่อง: 1) ราคากลางกุ้งกระทรวงพาณิชย์ (ค้าส่ง/ค้าปลีก) 2) ขนส่งแช่เย็น 2–8°C vs แช่แข็ง -18°C และต้นทุนถึงมือ 3) สมัครงานทีมจับ-คัด-แพ็ก 4) วิธีสั่งซื้อและอัปเกรด Buyer Pro ผ่าน LINE OA / โทรศัพท์ครับ';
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
          text: 'สวัสดีครับ ผู้ช่วย ShrimpMarket ยินดีให้บริการ สอบถามเรื่องไซซ์กุ้ง ราคากลางกระทรวงพาณิชย์ ขนส่งแช่เย็น/แช่แข็ง หรือวิธีสมัครงานทีมจับ-คัด-แพ็กได้เลยครับ',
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
                <div style="font-size:0.72rem; opacity:0.82;">ราคากลาง ก.พาณิชย์ • แช่เย็น/แช่แข็ง • ทีมคนงาน</div>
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
