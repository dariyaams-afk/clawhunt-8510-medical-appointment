/*
 * 青岚综合门诊部 · 医疗预约站（参考成品）
 * 零外部依赖：无 CDN、无图片、无字体、无网络请求。
 * 数据与 ../02-输入素材/data.json 同构同值，修改须同步。
 * 纯逻辑函数可在 Node 中 require 测试（见文件末尾 module.exports 守卫），
 * 浏览器行为仅在存在 document 时启动。
 */
'use strict';

/* ================= 数据（与 data.json 一致） ================= */

const DEPARTMENTS = [
  { id: 'internal', name: '内科', desc: '高血压、糖尿病、呼吸与消化系统常见病' },
  { id: 'surgery', name: '外科', desc: '普外、骨关节与体表肿物评估' },
  { id: 'pediatrics', name: '儿科', desc: '儿童发热、咳嗽、生长发育咨询' },
  { id: 'ophthalmology', name: '眼科', desc: '视力检查、干眼与眼底筛查' },
];

const DOCTORS = [
  { id: 'd01', name: '林晚晴', departmentId: 'internal', title: '主任医师', specialties: ['高血压', '糖尿病', '慢病管理'], fee: 35, slotCapacity: 4, workdays: [1, 2, 3, 4, 5], periods: ['am', 'pm'], intro: '从事内科临床 18 年，擅长慢病长期随访与用药调整。' },
  { id: 'd02', name: '周牧遥', departmentId: 'internal', title: '副主任医师', specialties: ['呼吸道感染', '哮喘', '胃肠不适'], fee: 25, slotCapacity: 4, workdays: [1, 3, 5, 6], periods: ['am', 'pm'], intro: '关注呼吸与消化系统常见病，讲解细致。' },
  { id: 'd03', name: '沈砚秋', departmentId: 'surgery', title: '主任医师', specialties: ['普外评估', '体表肿物', '术后复查'], fee: 35, slotCapacity: 3, workdays: [2, 4, 6], periods: ['am'], intro: '普外科方向，擅长术前评估与术后康复指导。' },
  { id: 'd04', name: '顾长宁', departmentId: 'surgery', title: '主治医师', specialties: ['骨关节疼痛', '运动损伤', '腰背痛'], fee: 20, slotCapacity: 4, workdays: [1, 2, 4, 5], periods: ['am', 'pm'], intro: '运动医学背景，重视功能康复训练。' },
  { id: 'd05', name: '苏小满', departmentId: 'pediatrics', title: '副主任医师', specialties: ['儿童发热', '咳嗽', '过敏'], fee: 25, slotCapacity: 5, workdays: [1, 2, 3, 4, 5, 6], periods: ['am', 'pm'], intro: '儿科临床 12 年，擅长与家长沟通病情。' },
  { id: 'd06', name: '陆则明', departmentId: 'pediatrics', title: '主治医师', specialties: ['生长发育', '营养咨询', '疫苗咨询'], fee: 20, slotCapacity: 4, workdays: [3, 5, 0], periods: ['am'], intro: '关注儿童生长发育评估与营养指导。' },
  { id: 'd07', name: '江雪遥', departmentId: 'ophthalmology', title: '副主任医师', specialties: ['干眼', '视疲劳', '屈光检查'], fee: 25, slotCapacity: 4, workdays: [1, 3, 4, 6], periods: ['am', 'pm'], intro: '擅长干眼综合治疗与青少年屈光筛查。' },
  { id: 'd08', name: '韩清晏', departmentId: 'ophthalmology', title: '主治医师', specialties: ['眼底筛查', '白内障评估', '青光眼随访'], fee: 20, slotCapacity: 3, workdays: [2, 5, 0], periods: ['am', 'pm'], intro: '眼底病方向，重视慢病相关眼部并发症筛查。' },
];

const SLOT_TEMPLATES = {
  am: ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30'],
  pm: ['14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00'],
};

const VISIT_TYPES = ['初诊', '复诊', '体检咨询'];
const BOOKING_WINDOW_DAYS = 14;
const STORAGE_KEY = 'qinglan-bookings-v1';

/* ================= 纯逻辑（可测） ================= */

function pad2(n) { return String(n).padStart(2, '0'); }

/** Date -> 'YYYY-MM-DD'（本地时区） */
function toDateStr(date) {
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
}

/** 'YYYY-MM-DD' -> 本地 Date（避免 UTC 解析偏移） */
function parseDateStr(str) {
  const parts = String(str).split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/** 从 startDate（含）起生成 n 天的日期选项 */
function getNextDays(startDate, n) {
  const days = [];
  const base = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  for (let i = 0; i < n; i += 1) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    days.push({
      dateStr: toDateStr(d),
      weekday: d.getDay(),
      weekdayName: WEEKDAY_NAMES[d.getDay()],
      label: (d.getMonth() + 1) + '月' + d.getDate() + '日',
      offset: i,
    });
  }
  return days;
}

/** 确定性哈希（FNV-1a 变体），用于演示已占号数，保证余号稳定可复现 */
function hashCode(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 某医生某日某时段的演示已占号数：0..slotCapacity */
function baseBooked(doctor, dateStr, time) {
  return hashCode(doctor.id + '|' + dateStr + '|' + time) % (doctor.slotCapacity + 1);
}

/** 统计本地未取消预约对某时段的占用数 */
function localBookedCount(bookings, doctorId, dateStr, time) {
  return (bookings || []).filter(function (b) {
    return b.status === 'booked' && b.doctorId === doctorId &&
      b.dateStr === dateStr && b.time === time;
  }).length;
}

/**
 * 余号计算：容量 - 演示已占 - 本地未取消占用，下限 0。
 * 取消预约后 status 变为 cancelled，占用自动释放（余号 +1）。
 */
function computeRemaining(doctor, dateStr, time, bookings) {
  const used = baseBooked(doctor, dateStr, time) +
    localBookedCount(bookings, doctor.id, dateStr, time);
  return Math.max(0, doctor.slotCapacity - used);
}

/**
 * 生成某医生某日的全部时段。
 * now 可注入以便测试；状态：available / full / past / off（当日不出诊返回 []）。
 */
function generateSlots(doctor, dateStr, bookings, now) {
  const date = parseDateStr(dateStr);
  if (toDateStr(date) !== dateStr || doctor.workdays.indexOf(date.getDay()) === -1) return [];
  const current = now || new Date();
  const today = toDateStr(current);
  const nowMinutes = current.getHours() * 60 + current.getMinutes();
  const slots = [];
  doctor.periods.forEach(function (period) {
    SLOT_TEMPLATES[period].forEach(function (time, index) {
      const hm = time.split(':').map(Number);
      const slotMinutes = hm[0] * 60 + hm[1];
      const remaining = computeRemaining(doctor, dateStr, time, bookings);
      let status = 'available';
      if (dateStr < today || (dateStr === today && slotMinutes <= nowMinutes)) status = 'past';
      else if (remaining <= 0) status = 'full';
      slots.push({
        id: doctor.id + '|' + dateStr + '|' + time,
        doctorId: doctor.id,
        dateStr: dateStr,
        period: period,
        periodName: period === 'am' ? '上午' : '下午',
        time: time,
        indexInPeriod: index,
        capacity: doctor.slotCapacity,
        remaining: remaining,
        status: status,
      });
    });
  });
  return slots;
}

/** 科室筛选 + 关键词搜索（姓名 / 擅长 / 职称） */
function filterDoctors(doctors, options) {
  const opts = options || {};
  const keyword = String(opts.keyword || '').trim().toLowerCase();
  return (doctors || []).filter(function (d) {
    if (opts.departmentId && opts.departmentId !== 'all' && d.departmentId !== opts.departmentId) {
      return false;
    }
    if (!keyword) return true;
    const haystack = [d.name, d.title].concat(d.specialties).join(' ').toLowerCase();
    return haystack.indexOf(keyword) !== -1;
  });
}

/**
 * 预约表单校验。返回 { valid, errors }，errors 为字段 -> 中文错误信息。
 * 规则与 data.json bookingRules 一致。
 */
function validateBookingForm(input) {
  const data = input || {};
  const errors = {};
  const name = String(data.name || '').trim();
  const nameLength = Array.from(name).length;
  if (nameLength < 2 || nameLength > 20) {
    errors.name = '姓名需为 2–20 个字符';
  } else if (!/^[\p{Script=Han}A-Za-z·]+$/u.test(name) || !/[\p{Script=Han}A-Za-z]/u.test(name)) {
    errors.name = '姓名只能包含中文、字母与间隔号';
  }
  const phone = String(data.phone || '').trim();
  if (!/^1[3-9]\d{9}$/.test(phone)) {
    errors.phone = '请输入 11 位有效手机号（1 开头，第二位 3–9）';
  }
  const ageRaw = String(data.age == null ? '' : data.age).trim();
  if (!/^\d{1,3}$/.test(ageRaw) || Number(ageRaw) < 0 || Number(ageRaw) > 120) {
    errors.age = '年龄需为 0–120 的整数';
  }
  if (VISIT_TYPES.indexOf(data.visitType) === -1) {
    errors.visitType = '请选择就诊类型（初诊 / 复诊 / 体检咨询）';
  }
  if (!data.doctorId) errors.doctorId = '请选择医生';
  if (typeof data.dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.dateStr) ||
      toDateStr(parseDateStr(data.dateStr)) !== data.dateStr) {
    errors.dateStr = '请选择有效的就诊日期';
  }
  if (typeof data.time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(data.time)) {
    errors.time = '请选择有效的就诊时段';
  }
  const note = String(data.note || '');
  if (Array.from(note).length > 200) errors.note = '症状备注不能超过 200 字';
  return { valid: Object.keys(errors).length === 0, errors: errors };
}

/**
 * 重复预约拦截：同手机号 + 同医生 + 同日期 + 同时段，
 * 已有未取消预约时返回该预约，否则返回 null。
 */
function findDuplicate(bookings, candidate) {
  const found = (bookings || []).filter(function (b) {
    return b.status === 'booked' &&
      String(b.phone).trim() === String(candidate.phone).trim() &&
      b.doctorId === candidate.doctorId &&
      b.dateStr === candidate.dateStr &&
      b.time === candidate.time;
  });
  return found.length ? found[0] : null;
}

/**
 * 预约号：BK-YYYYMMDD-XXXX，XXXX 由种子哈希生成 4 位大写字母数字，
 * 同一种子结果稳定，不同种子大概率不同。
 */
function generateBookingId(dateStr, seed) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let h = hashCode(String(seed) + '|' + dateStr);
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += alphabet[h % alphabet.length];
    h = Math.floor(h / alphabet.length) + hashCode(suffix + i) % 997;
  }
  return 'BK-' + dateStr.replace(/-/g, '') + '-' + suffix;
}

/** 排队号：上午 A### / 下午 P###，按时段序号与已占号数推导，范围 001–999 */
function generateQueueNumber(period, indexInPeriod, alreadyBooked) {
  const prefix = period === 'am' ? 'A' : 'P';
  const seq = Math.min(999, Math.max(1, indexInPeriod * 10 + alreadyBooked + 1));
  return prefix + String(seq).padStart(3, '0');
}

/** 号源统计：给定医生列表与日期，汇总时段数 / 可约数 / 余号总数 / 满号数 */
function summarizeSlots(doctors, dateStr, bookings, now) {
  now = now || new Date();
  const summary = { doctorCount: 0, slotCount: 0, availableCount: 0, fullCount: 0, pastCount: 0, remainingTotal: 0 };
  (doctors || []).forEach(function (doctor) {
    const slots = generateSlots(doctor, dateStr, bookings, now);
    if (slots.length) summary.doctorCount += 1;
    slots.forEach(function (s) {
      summary.slotCount += 1;
      if (s.status === 'available') {
        summary.availableCount += 1;
        summary.remainingTotal += s.remaining;
      } else if (s.status === 'full') summary.fullCount += 1;
      else if (s.status === 'past') summary.pastCount += 1;
    });
  });
  return summary;
}

/** 在已有记录中分配唯一预约号，已取消预约仍保留原编号。 */
function allocateBookingId(dateStr, seed, bookings) {
  const initial = generateBookingId(dateStr, seed);
  const used = new Set((bookings || []).map(function (b) { return b.id; }));
  if (!used.has(initial)) return initial;
  const prefix = initial.slice(0, -4);
  const start = parseInt(initial.slice(-4), 36);
  const space = Math.pow(36, 4);
  for (let i = 1; i <= used.size && i < space; i += 1) {
    const suffix = ((start + i) % space).toString(36).toUpperCase().padStart(4, '0');
    if (!used.has(prefix + suffix)) return prefix + suffix;
  }
  return null;
}

/** 同一医生、日期和上下午分别排队，取消释放容量但保留原排队号。 */
function allocateQueueNumber(doctor, slot, bookings) {
  const used = new Set();
  (bookings || []).forEach(function (b) {
    if (b.doctorId === doctor.id && b.dateStr === slot.dateStr) used.add(b.queueNumber);
  });
  SLOT_TEMPLATES[slot.period].forEach(function (time, index) {
    const count = baseBooked(doctor, slot.dateStr, time);
    for (let i = 0; i < count; i += 1) {
      used.add(generateQueueNumber(slot.period, index, i));
    }
  });
  const start = Number(generateQueueNumber(slot.period, slot.indexInPeriod, 0).slice(1)) - 1;
  for (let i = 0; i < 999; i += 1) {
    const number = generateQueueNumber(slot.period, 0, (start + i) % 999);
    if (!used.has(number)) return number;
  }
  return null;
}

function departmentName(id) {
  const found = DEPARTMENTS.filter(function (d) { return d.id === id; })[0];
  return found ? found.name : id;
}

/* ================= 浏览器应用 ================= */

function initApp() {
  const state = {
    departmentId: 'all',
    keyword: '',
    dateStr: toDateStr(new Date()),
    selected: null, // { doctor, slot }
    bookings: [],
    pendingConfirm: null,
  };

  const els = {
    deptTabs: document.getElementById('dept-tabs'),
    search: document.getElementById('doctor-search'),
    dateStrip: document.getElementById('date-strip'),
    stats: document.getElementById('slot-stats'),
    doctorList: document.getElementById('doctor-list'),
    emptyState: document.getElementById('empty-state'),
    panel: document.getElementById('booking-panel'),
    panelSummary: document.getElementById('panel-summary'),
    form: document.getElementById('booking-form'),
    confirmBox: document.getElementById('confirm-box'),
    confirmSummary: document.getElementById('confirm-summary'),
    myList: document.getElementById('my-bookings'),
    myEmpty: document.getElementById('my-empty'),
    toast: document.getElementById('toast'),
  };

  let memoryOnly = false;
  let lastRaw;
  let writing = false;
  let toastTimer;

  function useMemory(reason) {
    memoryOnly = true;
    document.getElementById('storage-warning').textContent = reason + '。后续预约和取消仅在当前页面有效，刷新后会丢失。';
  }

  function readBookings() {
    if (memoryOnly) return false;
    let raw;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      useMemory('本机存储不可用');
      return false;
    }
    if (raw === lastRaw) return false;
    try {
      const parsed = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new TypeError('预约数据格式无效');
      const ids = new Set();
      let damaged = false;
      const records = parsed.filter(function (b) {
        if (!b || typeof b !== 'object' || Array.isArray(b) ||
            typeof b.id !== 'string' || !b.id || ids.has(b.id) ||
            typeof b.doctorId !== 'string' || typeof b.dateStr !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(b.dateStr) || typeof b.time !== 'string' ||
            typeof b.phone !== 'string' || !/^1[3-9]\d{9}$/.test(b.phone.trim()) ||
            typeof b.name !== 'string' || !b.name.trim() ||
            (b.status != null && b.status !== 'booked' && b.status !== 'cancelled')) return false;
        const doctor = DOCTORS.find(function (d) { return d.id === b.doctorId; });
        const date = parseDateStr(b.dateStr);
        if (!doctor || toDateStr(date) !== b.dateStr || doctor.workdays.indexOf(date.getDay()) === -1) return false;
        const period = doctor.periods.find(function (p) { return SLOT_TEMPLATES[p].indexOf(b.time) !== -1; });
        if (!period) return false;
        ids.add(b.id);
        if (!/^BK-\d{8}-[A-Z0-9]{4}$/.test(b.id) ||
            typeof b.queueNumber !== 'string' || !/^[AP]\d{3}$/.test(b.queueNumber) ||
            VISIT_TYPES.indexOf(b.visitType) === -1) damaged = true;
        b.phone = b.phone.trim();
        b.name = b.name.trim();
        b.doctorName = doctor.name;
        b.departmentName = departmentName(doctor.departmentId);
        b.period = period;
        b.periodName = period === 'pm' ? '下午' : '上午';
        b.visitType = VISIT_TYPES.indexOf(b.visitType) === -1 ? '' : b.visitType;
        b.queueNumber = typeof b.queueNumber === 'string' ? b.queueNumber : '-';
        b.fee = doctor.fee;
        b.status = b.status === 'cancelled' ? 'cancelled' : 'booked';
        return true;
      });
      if (damaged || records.length !== parsed.length) {
        useMemory('部分本机预约记录损坏，已停止写入原数据');
        state.bookings.forEach(function (previous) {
          if (!ids.has(previous.id)) records.push(previous);
        });
      }
      state.bookings = records;
      lastRaw = raw;
      return true;
    } catch (err) {
      useMemory('本机预约数据损坏，已保留原始存储内容');
      return false;
    }
  }

  /* 写入前再次核对存储快照。返回 false 时尚未修改内存或持久化数据。 */
  function saveBookings(next) {
    if (!memoryOnly) {
      try {
        const raw = JSON.stringify(next);
        if (window.localStorage.getItem(STORAGE_KEY) !== lastRaw) return false;
        window.localStorage.setItem(STORAGE_KEY, raw);
        lastRaw = raw;
      } catch (err) {
        useMemory('本机存储写入失败，可能已达到容量上限');
      }
    }
    state.bookings = next;
    return true;
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    els.toast.textContent = message;
    toastTimer = window.setTimeout(function () { els.toast.textContent = ''; }, 5200);
  }

  /* 支持 Web Locks 时，将同源页面的读取、核验和写入串行化。 */
  async function changeBookings(action) {
    if (writing) return;
    writing = true;
    const button = document.getElementById('confirm-submit');
    const restoreButton = document.activeElement === button;
    if (button) button.disabled = true;
    let started = false;
    function run() {
      started = true;
      /* 只有写入前发现快照变化才重试，且每次均重新核验业务条件。 */
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (action() !== false) return;
      }
      const pending = state.pendingConfirm;
      const valid = refreshAvailability(true, pending);
      if (!pending || valid) showToast('预约记录正在变化，本次未写入，请核对后重试。');
    }
    try {
      try {
        const locks = !memoryOnly && window.navigator.locks;
        if (locks && typeof locks.request === 'function') {
          await locks.request(STORAGE_KEY, run);
          return;
        }
      } catch (err) {
        if (started) throw err;
      }
      run();
    } catch (err) {
      showToast('操作未能正常完成，请在我的预约中核对记录。');
    } finally {
      writing = false;
      if (button) button.disabled = false;
      if (restoreButton && state.pendingConfirm && document.activeElement === document.body) button?.focus();
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---- 科室筛选 ---- */
  function renderDeptTabs() {
    const tabs = [{ id: 'all', name: '全部科室' }].concat(DEPARTMENTS);
    els.deptTabs.innerHTML = tabs.map(function (t) {
      const active = state.departmentId === t.id;
      return '<button type="button" aria-pressed="' + active + '"' +
        ' class="dept-tab' + (active ? ' is-active' : '') + '"' +
        ' data-dept="' + t.id + '" aria-label="' + escapeHtml(t.name) + '"' +
        (t.desc ? ' title="' + escapeHtml(t.desc) + '"' : '') + '>' + escapeHtml(t.name) + '</button>';
    }).join('');
  }

  /* ---- 14 天日期选择 ---- */
  function renderDateStrip(now) {
    const days = getNextDays(now || new Date(), BOOKING_WINDOW_DAYS);
    els.dateStrip.innerHTML = days.map(function (d) {
      const active = state.dateStr === d.dateStr;
      const tag = (d.offset === 0 ? '今天 ' : (d.offset === 1 ? '明天 ' : '')) + d.weekdayName;
      return '<button type="button" class="date-chip' + (active ? ' is-active' : '') + '"' +
        ' data-date="' + d.dateStr + '" aria-pressed="' + active + '"' +
        ' aria-label="' + d.dateStr.slice(0, 4) + '年' + d.label + ' ' + tag + '">' +
        '<span class="date-chip__tag">' + tag + '</span>' +
        '<span class="date-chip__label">' + d.label + '</span></button>';
    }).join('');
  }

  /* ---- 号源统计 ---- */
  function renderStats(visibleDoctors, now) {
    const s = summarizeSlots(visibleDoctors, state.dateStr, state.bookings, now);
    els.stats.innerHTML =
      '<span>当前筛选下出诊医生 <strong>' + s.doctorCount + '</strong> 位</span>' +
      '<span>时段 <strong>' + s.slotCount + '</strong> 个</span>' +
      '<span>可预约 <strong>' + s.availableCount + '</strong> 个</span>' +
      '<span>可预约剩余号源 <strong>' + s.remainingTotal + '</strong> 个</span>' +
      '<span>已满 <strong>' + s.fullCount + '</strong> 个</span>';
  }

  /* ---- 医生与时段 ---- */
  function slotButton(doctor, slot) {
    const selected = state.selected && state.selected.slot.id === slot.id;
    let label = slot.time;
    let hint = '余 ' + slot.remaining;
    if (slot.status === 'full') hint = '已满';
    if (slot.status === 'past') hint = '已过';
    const disabled = slot.status !== 'available';
    return '<button type="button" class="slot' + (selected ? ' is-selected' : '') +
      (disabled ? ' is-disabled' : '') + '"' +
      ' data-doctor="' + doctor.id + '" data-time="' + slot.time + '"' +
      ' data-period="' + slot.period + '"' +
      (disabled ? ' disabled aria-disabled="true"' : '') +
      ' aria-pressed="' + !!selected + '"' +
      ' aria-label="' + escapeHtml(doctor.name) + ' ' + slot.dateStr + ' ' + slot.periodName + ' ' + slot.time + '，' + hint + '">' +
      '<span class="slot__time">' + label + '</span>' +
      '<span class="slot__hint">' + hint + '</span></button>';
  }

  function renderDoctors(now) {
    now = now || new Date();
    const visible = filterDoctors(DOCTORS, {
      departmentId: state.departmentId, keyword: state.keyword,
    });
    if (state.selected && visible.indexOf(state.selected.doctor) === -1) {
      clearSelection();
      renderPanel();
    }
    renderStats(visible, now);
    if (!visible.length) {
      els.doctorList.innerHTML = '';
      els.emptyState.hidden = false;
      els.emptyState.textContent = '没有找到符合条件的医生，请换个科室或关键词试试。';
      return;
    }
    els.emptyState.hidden = true;
    els.doctorList.innerHTML = visible.map(function (doctor) {
      const slots = generateSlots(doctor, state.dateStr, state.bookings, now);
      const avatar = doctor.name.slice(0, 1);
      let slotsHtml;
      if (!slots.length) {
        slotsHtml = '<p class="doctor-card__off">该医生当日不出诊，请选择其他日期。</p>';
      } else {
        const am = slots.filter(function (s) { return s.period === 'am'; });
        const pm = slots.filter(function (s) { return s.period === 'pm'; });
        slotsHtml =
          (am.length ? '<div class="slot-group"><h4>上午</h4><div class="slot-grid">' +
            am.map(function (s) { return slotButton(doctor, s); }).join('') + '</div></div>' : '') +
          (pm.length ? '<div class="slot-group"><h4>下午</h4><div class="slot-grid">' +
            pm.map(function (s) { return slotButton(doctor, s); }).join('') + '</div></div>' : '');
      }
      return '<article class="doctor-card" aria-label="' + escapeHtml(doctor.name) + '医生">' +
        '<header class="doctor-card__head">' +
        '<span class="avatar" aria-hidden="true">' + escapeHtml(avatar) + '</span>' +
        '<div class="doctor-card__meta">' +
        '<h3>' + escapeHtml(doctor.name) + ' <span class="doctor-card__title">' +
        escapeHtml(doctor.title) + '</span></h3>' +
        '<p class="doctor-card__dept">' + escapeHtml(departmentName(doctor.departmentId)) +
        ' · 挂号费 ¥' + doctor.fee + '</p>' +
        '<p class="doctor-card__spec">擅长：' + escapeHtml(doctor.specialties.join('、')) + '</p>' +
        '<p class="doctor-card__intro">' + escapeHtml(doctor.intro) + '</p>' +
        '</div></header>' + slotsHtml + '</article>';
    }).join('');
  }

  /* ---- 预约面板 ---- */
  function renderPanel() {
    if (!state.selected) {
      els.panelSummary.innerHTML = '<p class="panel__placeholder">请先在医生列表中选择可预约时段，再填写就诊人信息。</p>';
      return;
    }
    const doctor = state.selected.doctor;
    const slot = state.selected.slot;
    const date = parseDateStr(slot.dateStr);
    els.panelSummary.innerHTML =
      '<p><strong>' + escapeHtml(doctor.name) + '</strong>（' +
      escapeHtml(departmentName(doctor.departmentId)) + ' · ' + escapeHtml(doctor.title) + '）</p>' +
      '<p>' + slot.dateStr + ' ' + WEEKDAY_NAMES[date.getDay()] + ' ' +
      slot.periodName + ' ' + slot.time + ' · 余号 ' + slot.remaining +
      ' · 挂号费 ¥' + doctor.fee + '</p>';
  }

  function setFieldError(field, message) {
    const input = els.form.elements[field];
    const errorEl = document.getElementById('error-' + field);
    if (input) {
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
      input.classList.toggle('is-invalid', !!message);
    }
    if (errorEl && errorEl.textContent !== (message || '')) errorEl.textContent = message || '';
  }

  function readForm() {
    const f = els.form.elements;
    return {
      name: f.name.value.trim(), phone: f.phone.value.trim(), age: f.age.value.trim(),
      visitType: f.visitType.value, note: f.note.value,
      doctorId: state.selected ? state.selected.doctor.id : '',
      dateStr: state.selected ? state.selected.slot.dateStr : '',
      time: state.selected ? state.selected.slot.time : '',
    };
  }

  /* ---- 确认页汇总 ---- */
  function showConfirm(data) {
    const doctor = state.selected.doctor;
    const slot = state.selected.slot;
    const date = parseDateStr(slot.dateStr);
    const rows = [
      ['就诊人', data.name + '（' + data.age + ' 岁）'],
      ['手机号', data.phone],
      ['就诊类型', data.visitType],
      ['科室 / 医生', departmentName(doctor.departmentId) + ' · ' + doctor.name + '（' + doctor.title + '）'],
      ['就诊时间', slot.dateStr + ' ' + WEEKDAY_NAMES[date.getDay()] + ' ' + slot.periodName + ' ' + slot.time],
      ['挂号费', '¥' + doctor.fee + '（到院支付，本站不收款）'],
      ['症状备注', data.note ? data.note : '无'],
    ];
    els.confirmSummary.innerHTML = rows.map(function (r) {
      return '<div class="confirm-row"><dt>' + escapeHtml(r[0]) + '</dt><dd>' +
        escapeHtml(r[1]) + '</dd></div>';
    }).join('');
    els.form.hidden = true;
    els.confirmBox.hidden = false;
    els.panel.scrollTop = 0;
    const title = document.getElementById('confirm-title');
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: 'nearest' });
  }

  /* ---- 我的预约 ---- */
  function hasStarted(booking, now) {
    const current = toDateStr(now) + ' ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    return booking.dateStr + ' ' + booking.time <= current;
  }

  function renderMyBookings(now) {
    now = now || new Date();
    const sorted = state.bookings.slice().sort(function (a, b) {
      return (a.dateStr + a.time).localeCompare(b.dateStr + b.time);
    });
    els.myEmpty.hidden = sorted.length > 0;
    els.myList.innerHTML = sorted.map(function (b) {
      const cancelled = b.status === 'cancelled';
      const expired = !cancelled && hasStarted(b, now);
      const statusText = cancelled ? '已取消' : (expired ? '已过期' : '待就诊');
      return '<li id="booking-entry-' + escapeHtml(b.id) + '" tabindex="-1" class="booking-item' + (cancelled ? ' is-cancelled' : '') + '">' +
        '<div class="booking-item__main">' +
        '<p class="booking-item__title">' + escapeHtml(b.doctorName) + ' · ' +
        escapeHtml(b.departmentName) + ' · ' + escapeHtml(b.visitType) + '</p>' +
        '<p class="booking-item__meta">' + escapeHtml(b.dateStr) + ' ' + escapeHtml(b.periodName) + ' ' +
        escapeHtml(b.time) + ' · 就诊人 ' + escapeHtml(b.name) + ' · ' + escapeHtml(b.phone) + '</p>' +
        '<p class="booking-item__meta">预约号 <strong>' + escapeHtml(b.id) + '</strong>' +
        ' · 排队号 <strong>' + escapeHtml(b.queueNumber) + '</strong>' +
        ' · 状态 ' + statusText + '</p>' +
        '<p class="booking-item__meta">挂号费 ¥' + escapeHtml(b.fee) +
        (cancelled || expired ? '' : '（到院支付，本站不收款）· 请提前 15 分钟凭预约号到院签到') + '</p></div>' +
        (cancelled || expired ? '' :
          '<button type="button" class="btn btn--ghost" data-cancel="' + escapeHtml(b.id) +
          '" aria-label="取消预约 ' + escapeHtml(b.id) + '">取消预约</button>') +
        '</li>';
    }).join('');
  }

  function closeConfirm() {
    state.pendingConfirm = null;
    els.confirmBox.hidden = true;
    els.confirmSummary.textContent = '';
    els.form.hidden = false;
  }

  function duplicateMessage(booking) {
    return '该手机号已预约同一医生同一时段（预约号 ' + booking.id + '），请勿重复提交。';
  }

  function validateField(field) {
    const data = readForm();
    const result = validateBookingForm(data);
    const duplicate = field === 'phone' && !result.errors.phone && state.selected && findDuplicate(state.bookings, data);
    setFieldError(field, duplicate ? duplicateMessage(duplicate) : result.errors[field] || '');
  }

  function clearSelection() {
    closeConfirm();
    state.selected = null;
    setFieldError('time', '');
    if (els.form.elements.phone.getAttribute('aria-invalid') === 'true') validateField('phone');
  }

  function focusPicker() {
    const target = (!els.emptyState.hidden && els.search) ||
      els.doctorList.querySelector('.slot:not([disabled])') ||
      els.dateStrip.querySelector('[aria-pressed="true"]') || els.search;
    target.focus();
  }

  function focusBooking(id) {
    const item = document.getElementById('booking-entry-' + id);
    if (!item) return;
    item.focus({ preventScroll: true });
    item.scrollIntoView({ block: 'center' });
  }

  function restoreRenderedFocus(active) {
    if (!active || active.isConnected || !active.dataset) return;
    let replacement;
    if (active.dataset.date) {
      replacement = els.dateStrip.querySelector('[data-date="' + active.dataset.date + '"]') ||
        els.dateStrip.querySelector('[aria-pressed="true"]');
    } else if (active.dataset.doctor) {
      replacement = els.doctorList.querySelector('.slot[data-doctor="' + active.dataset.doctor + '"][data-time="' + active.dataset.time + '"]:not([disabled])');
      if (!replacement) replacement = els.dateStrip.querySelector('[aria-pressed="true"]');
    } else if (active.dataset.cancel) {
      const record = document.getElementById('booking-entry-' + active.dataset.cancel);
      replacement = record ? record.querySelector('button') || record : document.getElementById('my-title');
    } else if (active.id) {
      replacement = document.getElementById(active.id);
    }
    if (replacement) replacement.focus({ preventScroll: true });
  }

  let firstDay = '';
  let lastPeriod = '';

  /* 使用同一时刻和同一份预约记录核验时段、统计和预约状态。 */
  function refreshAvailability(force, candidate) {
    const changed = readBookings();
    const now = new Date();
    const today = toDateStr(now);
    const period = today + '|' + Math.floor((now.getHours() * 60 + now.getMinutes()) / 30);
    const timeChanged = lastPeriod !== period;
    if (!force && !changed && !timeChanged && !candidate) return !!state.selected;
    lastPeriod = period;
    const active = document.activeElement;
    const checking = !!candidate || els.confirmBox.contains(active);
    if (firstDay !== today) {
      firstDay = today;
      const days = getNextDays(now, BOOKING_WINDOW_DAYS);
      if (!days.some(function (d) { return d.dateStr === state.dateStr; })) state.dateStr = today;
      renderDateStrip(now);
    }
    const data = candidate || state.pendingConfirm;
    const duplicate = data && findDuplicate(state.bookings, data);
    let problem = '';
    if (state.selected) {
      const selected = state.selected;
      const fresh = generateSlots(selected.doctor, selected.slot.dateStr, state.bookings, now)
        .find(function (s) { return s.time === selected.slot.time; });
      if (selected.slot.dateStr !== state.dateStr || !fresh) {
        problem = '原就诊日期或时段已不可用，请重新选择。';
      } else if (fresh.status === 'past') {
        problem = '该时段已经开始，请选择其他时段。';
      } else if (fresh.status !== 'available' || fresh.remaining < 1) {
        problem = '该时段已经满号，请选择其他时段。';
      }
      if (problem) {
        clearSelection();
        setFieldError('time', problem);
      } else {
        selected.slot = fresh;
      }
    }
    if (duplicate) {
      if (state.pendingConfirm) closeConfirm();
      setFieldError('phone', duplicateMessage(duplicate));
    } else if (els.form.elements.phone.getAttribute('aria-invalid') === 'true') {
      validateField('phone');
    }
    if (!candidate || changed || timeChanged || problem || duplicate) {
      renderDoctors(now);
      renderPanel();
      renderMyBookings(now);
    }
    if (duplicate || problem) showToast(duplicate ? duplicateMessage(duplicate) : problem);
    if (checking && duplicate) {
      els.form.elements.phone.focus();
    } else if (checking && problem) {
      focusPicker();
    } else {
      restoreRenderedFocus(active);
    }
    return !!state.selected && !duplicate && !problem;
  }

  function monitorClock() {
    refreshAvailability(false);
    window.setTimeout(monitorClock, 60000 - Date.now() % 60000);
  }

  /* ---- 事件绑定 ---- */
  els.deptTabs.addEventListener('click', function (event) {
    const btn = event.target.closest('[data-dept]');
    if (!btn) return;
    state.departmentId = btn.getAttribute('data-dept');
    renderDeptTabs();
    renderDoctors();
    const again = els.deptTabs.querySelector('[data-dept="' + state.departmentId + '"]');
    if (again) again.focus();
  });

  els.search.addEventListener('input', function () {
    state.keyword = els.search.value;
    renderDoctors();
  });

  els.dateStrip.addEventListener('click', function (event) {
    const btn = event.target.closest('[data-date]');
    if (!btn) return;
    const nextDate = btn.getAttribute('data-date');
    if (nextDate !== state.dateStr) clearSelection();
    state.dateStr = nextDate;
    renderDateStrip();
    refreshAvailability(true);
    const again = els.dateStrip.querySelector('[data-date="' + state.dateStr + '"]');
    if (again) again.focus();
  });

  els.doctorList.addEventListener('click', function (event) {
    const btn = event.target.closest('.slot:not([disabled])');
    if (!btn) return;
    const previousDate = state.dateStr;
    refreshAvailability(false);
    if (previousDate !== state.dateStr) {
      showToast('预约日期已更新，请重新选择时段。');
      focusPicker();
      return;
    }
    const doctor = DOCTORS.filter(function (d) {
      return d.id === btn.getAttribute('data-doctor');
    })[0];
    const slots = generateSlots(doctor, state.dateStr, state.bookings, new Date());
    const slot = slots.filter(function (s) {
      return s.time === btn.getAttribute('data-time');
    })[0];
    if (!slot || slot.status !== 'available') {
      clearSelection();
      refreshAvailability(true);
      setFieldError('time', '该时段已不可预约，请重新选择。');
      showToast('该时段已不可预约，请重新选择。');
      focusPicker();
      return;
    }
    clearSelection();
    state.selected = { doctor: doctor, slot: slot };
    renderDoctors();
    renderPanel();
    els.panel.scrollTop = 0;
    const firstField = els.form.elements.name;
    firstField.focus({ preventScroll: true });
    firstField.scrollIntoView({ block: 'center', inline: 'nearest' });
  });

  ['name', 'phone', 'age', 'visitType', 'note'].forEach(function (field) {
    const input = els.form.elements[field];
    if (!input) return;
    input.addEventListener('blur', function () { validateField(field); });
    input.addEventListener('input', function () {
      if (state.pendingConfirm) closeConfirm();
      if (field === 'note' || input.getAttribute('aria-invalid') === 'true') validateField(field);
    });
    if (field === 'visitType') input.addEventListener('change', function () { validateField(field); });
  });

  /* 保留原生 maxlength，并在浏览器截断输入前按 Unicode 码点核对备注。 */
  function guardNoteLength(event) {
    if (event.isComposing || !event.cancelable) return;
    const note = event.currentTarget;
    let text = event.data;
    if (event.clipboardData) text = event.clipboardData.getData('text/plain');
    if (event.dataTransfer) text = event.dataTransfer.getData('text/plain');
    if (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') text = '\n';
    if (typeof text !== 'string' || !text) return;
    text = text.replace(/\r\n?/g, '\n');
    const from = note.selectionStart;
    const to = note.selectionEnd;
    const next = note.value.slice(0, from) + text + note.value.slice(to);
    if (next.length <= note.maxLength) return;
    event.preventDefault();
    if (next.length > note.maxLength * 2 || Array.from(next).length > note.maxLength) {
      setFieldError('note', '症状备注不能超过 200 字，本次输入未添加。');
      return;
    }
    /* 代理对占两个 UTF-16 单元，实际字符数仍符合上限时保留完整字符。 */
    note.setRangeText(text, from, to, 'end');
    note.dispatchEvent(new Event('input', { bubbles: true }));
  }
  els.form.elements.note.addEventListener('beforeinput', guardNoteLength);
  els.form.elements.note.addEventListener('paste', guardNoteLength);

  els.form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (state.pendingConfirm) return;
    if (!state.selected) {
      setFieldError('time', '请先选择医生与就诊时段。');
      showToast('请先选择医生与就诊时段。');
      focusPicker();
      return;
    }
    const data = readForm();
    const result = validateBookingForm(data);
    ['name', 'phone', 'age', 'visitType', 'note'].forEach(function (field) {
      setFieldError(field, result.errors[field] || '');
    });
    if (!result.valid) {
      const firstBad = els.form.querySelector('[aria-invalid="true"]');
      if (firstBad) firstBad.focus();
      return;
    }
    if (!refreshAvailability(true, data)) return;
    data.note = data.note.trim();
    data.age = String(Number(data.age));
    state.pendingConfirm = data;
    showConfirm(data);
  });

  document.getElementById('confirm-back').addEventListener('click', function () {
    closeConfirm();
    els.panel.scrollTop = 0;
    els.form.elements.name.focus();
  });

  document.getElementById('confirm-submit').addEventListener('click', function () {
    const data = state.pendingConfirm;
    if (!data || !state.selected || writing) return;
    changeBookings(function () {
      if (data !== state.pendingConfirm || !state.selected) return;
      const selected = state.selected;
      if (data.doctorId !== selected.doctor.id || data.dateStr !== selected.slot.dateStr || data.time !== selected.slot.time) {
        clearSelection();
        refreshAvailability(true);
        showToast('预约时段已变化，请重新选择并核对。');
        focusPicker();
        return;
      }
      /* 在写入操作内部重新读取存储，核对余号、时间及重复预约。 */
      if (!refreshAvailability(true, data)) return;
      return commitBooking(data);
    });
  });

  function commitBooking(data) {
    const doctor = state.selected.doctor;
    const slot = state.selected.slot;
    const seed = data.phone + '|' + doctor.id + '|' + slot.time + '|' + Date.now();
    const bookingId = allocateBookingId(slot.dateStr, seed, state.bookings);
    const queueNumber = allocateQueueNumber(doctor, slot, state.bookings);
    if (!bookingId || !queueNumber) {
      const message = '当前可用编号已用尽，请选择其他日期或上下午时段。';
      clearSelection();
      refreshAvailability(true);
      setFieldError('time', message);
      showToast(message);
      const dateButton = els.dateStrip.querySelector('[aria-pressed="true"]');
      if (dateButton) dateButton.focus();
      return;
    }
    const booking = {
      id: bookingId,
      queueNumber: queueNumber,
      doctorId: doctor.id,
      doctorName: doctor.name,
      departmentName: departmentName(doctor.departmentId),
      dateStr: slot.dateStr,
      period: slot.period,
      periodName: slot.periodName,
      time: slot.time,
      name: String(data.name).trim(),
      phone: String(data.phone).trim(),
      age: Number(data.age),
      visitType: data.visitType,
      note: String(data.note || '').trim(),
      fee: doctor.fee,
      status: 'booked',
      createdAt: new Date().toISOString(),
    };
    if (!saveBookings(state.bookings.concat(booking))) return false;
    clearSelection();
    els.form.reset();
    ['name', 'phone', 'age', 'visitType', 'note'].forEach(function (field) {
      setFieldError(field, '');
    });
    refreshAvailability(true);
    showToast('预约成功！预约号 ' + booking.id + '，排队号 ' + booking.queueNumber +
      '。请提前 15 分钟到院签到，到院支付。' + (memoryOnly ? '记录仅在当前页有效。' : ''));
    focusBooking(booking.id);
  }

  els.myList.addEventListener('click', function (event) {
    const btn = event.target.closest('[data-cancel]');
    if (!btn || writing) return;
    const id = btn.getAttribute('data-cancel');
    const booking = state.bookings.find(function (b) { return b.id === id; });
    if (!booking || booking.status !== 'booked') return;
    if (hasStarted(booking, new Date())) {
      refreshAvailability(true);
      showToast('该预约时段已经开始，无法取消。');
      return;
    }
    if (!window.confirm('确定取消预约 ' + id + ' 吗？取消后号源将释放。')) return;
    changeBookings(function () {
      readBookings();
      const current = state.bookings.find(function (b) { return b.id === id; });
      const now = new Date();
      if (!current || current.status !== 'booked' || hasStarted(current, now) ||
          current.doctorId !== booking.doctorId || current.dateStr !== booking.dateStr ||
          current.time !== booking.time || current.phone !== booking.phone) {
        refreshAvailability(true);
        showToast('预约已取消、已开始或记录已变化，本次未重复释放号源。');
        return;
      }
      const next = state.bookings.map(function (b) {
        return b === current ? { ...b, status: 'cancelled', cancelledAt: now.toISOString() } : b;
      });
      if (!saveBookings(next)) return false;
      refreshAvailability(true);
      showToast('已取消预约 ' + id + '，号源已释放。' + (memoryOnly ? '更改仅在当前页有效。' : ''));
      focusBooking(id);
    });
  });

  window.addEventListener('storage', function (event) {
    if (event.key === STORAGE_KEY || event.key === null) refreshAvailability(false);
  });
  function resume() {
    if (!document.hidden) refreshAvailability(false);
  }
  window.addEventListener('focus', resume);
  window.addEventListener('pageshow', resume);
  document.addEventListener('visibilitychange', resume);
  renderDeptTabs();
  monitorClock();
  document.getElementById('review-submit').disabled = false;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
}

/* Node 测试引用守卫：浏览器中 module 未定义，不执行 */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DEPARTMENTS: DEPARTMENTS,
    DOCTORS: DOCTORS,
    SLOT_TEMPLATES: SLOT_TEMPLATES,
    VISIT_TYPES: VISIT_TYPES,
    BOOKING_WINDOW_DAYS: BOOKING_WINDOW_DAYS,
    toDateStr: toDateStr,
    parseDateStr: parseDateStr,
    getNextDays: getNextDays,
    hashCode: hashCode,
    baseBooked: baseBooked,
    localBookedCount: localBookedCount,
    computeRemaining: computeRemaining,
    generateSlots: generateSlots,
    filterDoctors: filterDoctors,
    validateBookingForm: validateBookingForm,
    findDuplicate: findDuplicate,
    generateBookingId: generateBookingId,
    generateQueueNumber: generateQueueNumber,
    allocateBookingId: allocateBookingId,
    allocateQueueNumber: allocateQueueNumber,
    summarizeSlots: summarizeSlots,
    departmentName: departmentName,
  };
}
