/**
 * ShrimpMarket — Searchable Province Dropdown (Combobox)
 * - ครบทั้ง 77 จังหวัด: 3 จังหวัดนำร่อง (ฉะเชิงเทรา, ชลบุรี, ระยอง) ขึ้นก่อน + 74 จังหวัดเรียง ก–ฮ
 * - เลื่อนดูรายการและพิมพ์ค้นหาบางส่วนได้ทันที (เช่น พิมพ์ "สมุทร" -> สมุทรปราการ, สมุทรสงคราม, สมุทรสาคร)
 * - รองรับ ArrowUp / ArrowDown / Enter / Escape และคลิกนอกกรอบเพื่อปิด
 * - ดีไซน์มินิมอลสไตล์ Apple / Samsung และห้ามใช้ Emoji เด็ดขาด (Vector SVG เท่านั้น)
 */

import { icon } from './icons.js';
import { DEFAULT_PROVINCE_ID, getOrderedProvinces } from '../data/thailandProvinces.js';

let comboboxBound = false;

function escapeAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeProvinceList(provinces = []) {
  const hasSupabaseUuidList =
    Array.isArray(provinces) &&
    provinces.length > 0 &&
    provinces.some((p) => p && (p.fromSupabase || UUID_RE.test(String(p.id || ''))));

  if (hasSupabaseUuidList) {
    return [...provinces]
      .filter((p) => p && p.id && (p.name_th || p.nameTh))
      .map((p) => ({
        ...p,
        id: String(p.id),
        nameTh: String(p.name_th || p.nameTh),
        name_th: String(p.name_th || p.nameTh),
        region: p.region || '',
      }))
      .sort((a, b) => a.name_th.localeCompare(b.name_th, 'th'));
  }

  return getOrderedProvinces(provinces).map((p) => ({
    ...p,
    name_th: p.name_th || p.nameTh,
  }));
}

/**
 * เรนเดอร์คอมโพเนนต์ Searchable Province Dropdown (Combobox)
 * - ใช้รายชื่อจังหวัดจากตาราง public.provinces ใน Supabase โดยตรง (province.id UUID เป็น value, province.name_th เป็นข้อความแสดงผล เรียง ก-ฮ)
 * - คง <input type="hidden" id="${id}" value="..." /> ไว้เพื่อให้ฟอร์มและ listener เดิมอ่านค่าได้ทันที
 */
export function renderProvinceCombobox({
  id,
  provinces = [],
  selectedId = '',
  includeAll = false,
  allLabel = 'ทุกจังหวัด',
  placeholder = 'พิมพ์ค้นหาชื่อจังหวัด...',
  showRegion = false,
  extraClass = '',
} = {}) {
  const ordered = normalizeProvinceList(provinces);
  const isSupabaseBacked = ordered.some((p) => p.fromSupabase || UUID_RE.test(String(p.id || '')));

  const matchSelected = (val) => {
    if (!val) return null;
    return (
      ordered.find(
        (p) => p.id === val || p.uuid === val || p.code === val || p.name_th === val || p.nameTh === val
      ) || null
    );
  };

  const defaultProv =
    matchSelected(DEFAULT_PROVINCE_ID) ||
    matchSelected('ฉะเชิงเทรา') ||
    ordered[0] ||
    null;

  const isAllSelected = includeAll && (!selectedId || selectedId === 'all');
  const selectedProv = isAllSelected ? null : matchSelected(selectedId) || defaultProv;
  const resolvedVal = isAllSelected ? 'all' : selectedProv?.id || DEFAULT_PROVINCE_ID;

  const displayLabel = isAllSelected
    ? allLabel
    : selectedProv
    ? showRegion && selectedProv.region
      ? `${selectedProv.name_th} (${selectedProv.region})`
      : selectedProv.name_th
    : 'ฉะเชิงเทรา';
  const isPilotSelected = Boolean(!isAllSelected && selectedProv?.isPilot);

  const allOptionHtml = includeAll
    ? `
      <button
        type="button"
        class="prov-combobox__option ${isAllSelected ? 'is-selected' : ''}"
        role="option"
        aria-selected="${isAllSelected ? 'true' : 'false'}"
        data-prov-option="1"
        data-value="all"
        data-label="${escapeAttr(allLabel)}"
        data-region=""
        data-pilot="0"
        data-search="${escapeAttr(`${allLabel.toLowerCase()} all ทั้งหมด`)}"
      >
        <span class="prov-combobox__opt-main">
          <span class="prov-combobox__opt-name">${escapeAttr(allLabel)}</span>
        </span>
      </button>`
    : '';

  const pilotOptions = ordered.filter((p) => p.isPilot);
  const otherOptions = ordered.filter((p) => !p.isPilot);

  const renderOpt = (p) => {
    const isSel = !isAllSelected && p.id === resolvedVal;
    const labelWithRegion = showRegion ? `${p.nameTh} (${p.region})` : p.nameTh;
    const searchTokens = `${p.nameTh} ${p.region} ${p.id} ${p.isPilot ? 'จังหวัดนำร่อง pilot' : ''}`.toLowerCase();
    return `
      <button
        type="button"
        class="prov-combobox__option ${isSel ? 'is-selected' : ''}"
        role="option"
        aria-selected="${isSel ? 'true' : 'false'}"
        data-prov-option="1"
        data-value="${escapeAttr(p.id)}"
        data-label="${escapeAttr(labelWithRegion)}"
        data-region="${escapeAttr(p.region)}"
        data-pilot="${p.isPilot ? '1' : '0'}"
        data-search="${escapeAttr(searchTokens)}"
      >
        <span class="prov-combobox__opt-main">
          <span class="prov-combobox__opt-name">${escapeAttr(p.nameTh)}</span>
          ${showRegion ? `<span class="prov-combobox__opt-region">${escapeAttr(p.region)}</span>` : ''}
        </span>
        ${p.isPilot ? '<span class="prov-combobox__pilot-tag">จังหวัดนำร่อง</span>' : ''}
      </button>`;
  };

  return `
    <div
      class="prov-combobox ${extraClass}"
      data-prov-combobox="1"
      data-combobox-id="${escapeAttr(id)}"
    >
      <input type="hidden" id="${escapeAttr(id)}" value="${escapeAttr(resolvedVal)}" data-prov-value="1" />
      <button
        type="button"
        class="prov-combobox__trigger form-control"
        data-prov-trigger="1"
        aria-haspopup="listbox"
        aria-expanded="false"
      >
        <span class="prov-combobox__display">
          <span class="prov-combobox__text" data-prov-text="1">${escapeAttr(displayLabel)}</span>
          <span class="prov-combobox__pilot-tag" data-prov-trigger-pilot="1" ${isPilotSelected ? '' : 'hidden'}>จังหวัดนำร่อง</span>
        </span>
        <span class="prov-combobox__chevron">${icon('chevron-right', 15)}</span>
      </button>
      <div class="prov-combobox__panel" data-prov-panel="1" hidden>
        <div class="prov-combobox__search-wrap">
          <span class="prov-combobox__search-icon">${icon('search', 14)}</span>
          <input
            type="text"
            class="prov-combobox__search"
            data-prov-search="1"
            placeholder="${escapeAttr(placeholder)}"
            autocomplete="off"
            aria-label="พิมพ์ค้นหาจังหวัด"
          />
        </div>
        <div class="prov-combobox__list" data-prov-list="1" role="listbox">
          ${allOptionHtml}
          ${
            isSupabaseBacked
              ? `<div class="prov-combobox__group-label" data-prov-group="others">จังหวัดทั้งหมด (${ordered.length} จังหวัด • ก–ฮ)</div>
                 ${ordered.map(renderOpt).join('')}`
              : `<div class="prov-combobox__group-label" data-prov-group="pilot">จังหวัดนำร่อง (3 จังหวัด)</div>
                 ${pilotOptions.map(renderOpt).join('')}
                 <div class="prov-combobox__group-label" data-prov-group="others">จังหวัดทั้งหมด (ก–ฮ)</div>
                 ${otherOptions.map(renderOpt).join('')}`
          }
          <div class="prov-combobox__empty" data-prov-empty="1" hidden>ไม่พบจังหวัดที่ค้นหา</div>
        </div>
      </div>
    </div>
  `;
}

function getVisibleOptions(root) {
  return Array.from(root.querySelectorAll('[data-prov-option="1"]')).filter((el) => !el.hidden);
}

function setActiveOption(root, optionEl) {
  root.querySelectorAll('[data-prov-option="1"].is-active').forEach((el) => el.classList.remove('is-active'));
  if (optionEl) {
    optionEl.classList.add('is-active');
    if (typeof optionEl.scrollIntoView === 'function') {
      optionEl.scrollIntoView({ block: 'nearest' });
    }
  }
}

function filterOptions(root, query) {
  const q = String(query || '').trim().toLowerCase();
  const options = Array.from(root.querySelectorAll('[data-prov-option="1"]'));
  let visibleCount = 0;
  let visiblePilot = 0;
  let visibleOther = 0;

  for (const opt of options) {
    const tokens = opt.dataset.search || '';
    const match = !q || tokens.includes(q);
    opt.hidden = !match;
    if (match) {
      visibleCount++;
      if (opt.dataset.pilot === '1') visiblePilot++;
      else if (opt.dataset.value !== 'all') visibleOther++;
    }
  }

  const pilotGroup = root.querySelector('[data-prov-group="pilot"]');
  const otherGroup = root.querySelector('[data-prov-group="others"]');
  if (pilotGroup) pilotGroup.hidden = visiblePilot === 0;
  if (otherGroup) otherGroup.hidden = visibleOther === 0;

  const emptyEl = root.querySelector('[data-prov-empty="1"]');
  if (emptyEl) emptyEl.hidden = visibleCount > 0;

  const visible = getVisibleOptions(root);
  setActiveOption(root, visible[0] || null);
}

function closeCombobox(root) {
  if (!root) return;
  const panel = root.querySelector('[data-prov-panel="1"]');
  const trigger = root.querySelector('[data-prov-trigger="1"]');
  if (panel) panel.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
  root.classList.remove('is-open');
}

function closeAllComboboxes(exceptRoot = null) {
  document.querySelectorAll('[data-prov-combobox="1"].is-open').forEach((el) => {
    if (el !== exceptRoot) closeCombobox(el);
  });
}

function openCombobox(root) {
  if (!root) return;
  closeAllComboboxes(root);
  const panel = root.querySelector('[data-prov-panel="1"]');
  const trigger = root.querySelector('[data-prov-trigger="1"]');
  const search = root.querySelector('[data-prov-search="1"]');
  if (!panel || !trigger) return;

  panel.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  root.classList.add('is-open');

  if (search) {
    search.value = '';
  }
  filterOptions(root, '');

  const selected = root.querySelector('[data-prov-option="1"].is-selected:not([hidden])');
  if (selected) {
    setActiveOption(root, selected);
  }

  if (search) {
    setTimeout(() => {
      try {
        search.focus();
      } catch {}
    }, 0);
  }
}

function selectOption(root, optionEl) {
  if (!root || !optionEl) return;
  const hiddenInput = root.querySelector('[data-prov-value="1"]');
  const textEl = root.querySelector('[data-prov-text="1"]');
  const pilotTag = root.querySelector('[data-prov-trigger-pilot="1"]');
  const nextVal = optionEl.dataset.value || '';
  const nextLabel = optionEl.dataset.label || '';
  const isPilot = optionEl.dataset.pilot === '1';

  const prevVal = hiddenInput ? hiddenInput.value : '';
  if (hiddenInput) hiddenInput.value = nextVal;
  if (textEl) textEl.textContent = nextLabel;
  if (pilotTag) pilotTag.hidden = !isPilot;

  root.querySelectorAll('[data-prov-option="1"]').forEach((el) => {
    const isSel = el === optionEl;
    el.classList.toggle('is-selected', isSel);
    el.setAttribute('aria-selected', isSel ? 'true' : 'false');
  });

  closeCombobox(root);

  if (hiddenInput && nextVal !== prevVal) {
    hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

/**
 * ผูก Global Event Delegation สำหรับ Searchable Province Combobox ทั้งระบบ
 * รองรับทั้งหน้าเว็บหลัก พอร์ทัล และ Modal ที่ถูกสร้างขึ้นแบบไดนามิก
 */
export function bindProvinceComboboxEvents() {
  if (comboboxBound || typeof document === 'undefined') return;
  comboboxBound = true;

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-prov-trigger="1"]');
    if (trigger) {
      e.preventDefault();
      const root = trigger.closest('[data-prov-combobox="1"]');
      if (root) {
        if (root.classList.contains('is-open')) closeCombobox(root);
        else openCombobox(root);
      }
      return;
    }

    const option = e.target.closest('[data-prov-option="1"]');
    if (option) {
      e.preventDefault();
      const root = option.closest('[data-prov-combobox="1"]');
      if (root) selectOption(root, option);
      return;
    }

    if (!e.target.closest('[data-prov-combobox="1"]')) {
      closeAllComboboxes();
    }
  });

  document.addEventListener('input', (e) => {
    const search = e.target.closest('[data-prov-search="1"]');
    if (!search) return;
    const root = search.closest('[data-prov-combobox="1"]');
    if (root) filterOptions(root, search.value);
  });

  document.addEventListener('keydown', (e) => {
    const root = e.target.closest('[data-prov-combobox="1"]');
    if (!root) return;

    const isOpen = root.classList.contains('is-open');

    if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        closeCombobox(root);
        const trigger = root.querySelector('[data-prov-trigger="1"]');
        if (trigger) trigger.focus();
      }
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        openCombobox(root);
        return;
      }
      const visible = getVisibleOptions(root);
      if (!visible.length) return;
      const currentIdx = visible.findIndex((el) => el.classList.contains('is-active'));
      let nextIdx;
      if (e.key === 'ArrowDown') {
        nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % visible.length;
      } else {
        nextIdx = currentIdx <= 0 ? visible.length - 1 : currentIdx - 1;
      }
      setActiveOption(root, visible[nextIdx]);
      return;
    }

    if (e.key === 'Enter' && isOpen) {
      e.preventDefault();
      const active =
        root.querySelector('[data-prov-option="1"].is-active:not([hidden])') ||
        getVisibleOptions(root)[0];
      if (active) selectOption(root, active);
    }
  });
}
