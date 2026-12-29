/*
 * 纯逻辑测试：node tests/logic.test.js 直接运行，零依赖（Node 内置 assert）。
 * 覆盖：日期窗口、时段生成、余号、筛选搜索、表单校验、重复拦截、
 * 预约号/排队号格式、号源统计、取消释放。
 */
'use strict';

const assert = require('node:assert');
const app = require('../03-参考成品/app.js');
const dataJson = require('../02-输入素材/data.json');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('ok - ' + name);
}

const doctor = app.DOCTORS[0]; // 林晚晴，内科，周一至周五全天，每时段容量 4
const monday = '2026-01-05'; // 2026-01-05 为周一
const sunday = '2026-01-04'; // 周日，林晚晴不出诊
const earlyMonday = new Date(2026, 0, 5, 7, 0, 0); // 周一 07:00，时段均未过

check('数据完整性：4 科室 8 医生', () => {
  assert.strictEqual(app.DEPARTMENTS.length, 4);
  assert.strictEqual(app.DOCTORS.length, 8);
  // R22：data.json 与成品内嵌数据逐项一致
  assert.deepStrictEqual(app.DEPARTMENTS, dataJson.departments);
  const byId = (a, b) => a.id.localeCompare(b.id);
  assert.deepStrictEqual(
    app.DOCTORS.slice().sort(byId).map((d) => ({ ...d, specialties: d.specialties.slice() })),
    dataJson.doctors.slice().sort(byId));
  assert.deepStrictEqual(app.SLOT_TEMPLATES, dataJson.scheduleRules.slotTemplates);
  assert.deepStrictEqual(app.VISIT_TYPES, dataJson.bookingRules.visitTypes);
  assert.strictEqual(app.BOOKING_WINDOW_DAYS, dataJson.scheduleRules.bookingWindowDays);
  app.DEPARTMENTS.forEach((dep) => assert.strictEqual(
    app.DOCTORS.filter((d) => d.departmentId === dep.id).length, 2));
});

check('14 天日期窗口：长度与首尾', () => {
  const days = app.getNextDays(new Date(2026, 0, 5), 14);
  assert.strictEqual(days.length, 14);
  assert.strictEqual(days[0].dateStr, '2026-01-05');
  assert.strictEqual(days[13].dateStr, '2026-01-18');
  assert.strictEqual(days[0].weekdayName, '周一');
});

check('全天出诊时段数：上午 8 + 下午 7 = 15', () => {
  const slots = app.generateSlots(doctor, monday, [], earlyMonday);
  assert.strictEqual(slots.length, 15);
  assert.strictEqual(slots.filter((s) => s.period === 'am').length, 8);
  assert.strictEqual(slots.filter((s) => s.period === 'pm').length, 7);
});

check('仅上午出诊医生时段数为 8', () => {
  const amOnly = app.DOCTORS.find((d) => d.id === 'd03');
  const tuesday = '2026-01-06';
  assert.strictEqual(app.generateSlots(amOnly, tuesday, [], new Date(2026, 0, 6, 7)).length, 8);
});

check('不出诊日返回空时段', () => {
  assert.deepStrictEqual(app.generateSlots(doctor, sunday, [], earlyMonday), []);
});

check('已过时段禁用：10:00 时 08:00 为 past、11:30 非 past', () => {
  const slots = app.generateSlots(doctor, monday, [], new Date(2026, 0, 5, 10, 0));
  assert.strictEqual(slots.find((s) => s.time === '08:00').status, 'past');
  assert.notStrictEqual(slots.find((s) => s.time === '11:30').status, 'past');
  // 恰在开始时刻也算已过；未来日期同一时刻不受影响
  const atStart = app.generateSlots(doctor, monday, [], new Date(2026, 0, 5, 8, 0));
  assert.strictEqual(atStart.find((s) => s.time === '08:00').status, 'past');
  const future = app.generateSlots(doctor, '2026-01-06', [], new Date(2026, 0, 5, 23, 59));
  assert.ok(future.every((s) => s.status !== 'past'));
});

check('余号确定性：同输入同结果且在 0..容量内', () => {
  const a = app.computeRemaining(doctor, monday, '09:00', []);
  const b = app.computeRemaining(doctor, monday, '09:00', []);
  assert.strictEqual(a, b);
  assert.ok(a >= 0 && a <= doctor.slotCapacity);
});

check('本地预约扣减余号、取消后释放', () => {
  const before = app.computeRemaining(doctor, monday, '09:30', []);
  const booking = { doctorId: doctor.id, dateStr: monday, time: '09:30', status: 'booked' };
  const during = app.computeRemaining(doctor, monday, '09:30', [booking]);
  assert.strictEqual(during, Math.max(0, before - 1));
  booking.status = 'cancelled';
  assert.strictEqual(app.computeRemaining(doctor, monday, '09:30', [booking]), before);
});

check('满号状态：余号 0 的时段 status=full', () => {
  const many = Array.from({ length: 10 }, () => ({
    doctorId: doctor.id, dateStr: monday, time: '08:30', status: 'booked',
  }));
  const slot = app.generateSlots(doctor, monday, many, earlyMonday)
    .find((s) => s.time === '08:30');
  assert.strictEqual(slot.remaining, 0);
  assert.strictEqual(slot.status, 'full');
});

check('科室筛选：内科 2 位、全部 8 位', () => {
  assert.strictEqual(app.filterDoctors(app.DOCTORS, { departmentId: 'internal' }).length, 2);
  assert.strictEqual(app.filterDoctors(app.DOCTORS, { departmentId: 'all' }).length, 8);
});

check('关键词搜索：姓名与擅长均可命中', () => {
  assert.strictEqual(app.filterDoctors(app.DOCTORS, { keyword: '林晚晴' })[0].id, 'd01');
  assert.ok(app.filterDoctors(app.DOCTORS, { keyword: '高血压' }).some((d) => d.id === 'd01'));
  assert.strictEqual(app.filterDoctors(app.DOCTORS, { keyword: '不存在的词' }).length, 0);
  assert.ok(app.filterDoctors(app.DOCTORS, { keyword: '主任医师' }).length >= 2);
  // 科室筛选与搜索叠加：内科搜高血压命中，外科搜高血压无结果
  assert.strictEqual(app.filterDoctors(app.DOCTORS,
    { departmentId: 'internal', keyword: '高血压' }).length, 1);
  assert.strictEqual(app.filterDoctors(app.DOCTORS,
    { departmentId: 'surgery', keyword: '高血压' }).length, 0);
});

const validForm = {
  name: '张小明', phone: '13800000000', age: '30', visitType: '初诊',
  doctorId: 'd01', dateStr: monday, time: '09:00', note: '',
};

check('合法表单通过校验', () => {
  const r = app.validateBookingForm(validForm);
  assert.strictEqual(r.valid, true);
  assert.deepStrictEqual(r.errors, {});
});

check('手机号校验：位数/号段错误被拦截', () => {
  assert.ok(app.validateBookingForm({ ...validForm, phone: '1380000000' }).errors.phone);
  assert.ok(app.validateBookingForm({ ...validForm, phone: '12800000000' }).errors.phone);
  assert.ok(app.validateBookingForm({ ...validForm, phone: '23800000000' }).errors.phone);
});

check('姓名/年龄/就诊类型校验', () => {
  assert.ok(app.validateBookingForm({ ...validForm, name: '张' }).errors.name);
  assert.ok(app.validateBookingForm({ ...validForm, name: '张3' }).errors.name);
  assert.ok(app.validateBookingForm({ ...validForm, age: '121' }).errors.age);
  assert.ok(app.validateBookingForm({ ...validForm, age: '-1' }).errors.age);
  assert.ok(app.validateBookingForm({ ...validForm, age: '3.5' }).errors.age);
  assert.ok(app.validateBookingForm({ ...validForm, visitType: '急诊' }).errors.visitType);
  assert.strictEqual(app.validateBookingForm({ ...validForm, age: '0' }).valid, true);
  assert.strictEqual(app.validateBookingForm({ ...validForm, age: '120' }).valid, true);
});

check('备注超 200 字被拦截', () => {
  assert.ok(app.validateBookingForm({ ...validForm, note: 'x'.repeat(201) }).errors.note);
  assert.strictEqual(app.validateBookingForm({ ...validForm, note: 'x'.repeat(200) }).valid, true);
});

check('重复预约拦截：同号同医生同时段命中，取消后放行', () => {
  const existing = [{ ...validForm, id: 'BK-20260105-TEST', status: 'booked' }];
  assert.ok(app.findDuplicate(existing, validForm));
  assert.strictEqual(app.findDuplicate(existing, { ...validForm, time: '10:00' }), null);
  assert.strictEqual(app.findDuplicate(existing, { ...validForm, phone: '13900000000' }), null);
  assert.strictEqual(app.findDuplicate(existing, { ...validForm, doctorId: 'd02' }), null);
  assert.strictEqual(app.findDuplicate(existing, { ...validForm, dateStr: '2026-01-06' }), null);
  existing[0].status = 'cancelled';
  assert.strictEqual(app.findDuplicate(existing, validForm), null);
});

check('预约号格式 BK-YYYYMMDD-XXXX 且种子稳定', () => {
  const id = app.generateBookingId(monday, 'seed-1');
  assert.match(id, /^BK-20260105-[A-Z0-9]{4}$/);
  assert.strictEqual(app.generateBookingId(monday, 'seed-1'), id);
  assert.notStrictEqual(app.generateBookingId(monday, 'seed-2'), id);
});

check('排队号格式：上午 A###、下午 P###', () => {
  assert.match(app.generateQueueNumber('am', 0, 0), /^A\d{3}$/);
  assert.match(app.generateQueueNumber('pm', 3, 2), /^P\d{3}$/);
  assert.strictEqual(app.generateQueueNumber('am', 0, 0), 'A001');
});

check('号源统计自洽：可用+满+已过=总时段', () => {
  const s = app.summarizeSlots(app.DOCTORS, monday, [], earlyMonday);
  assert.strictEqual(s.availableCount + s.fullCount + s.pastCount, s.slotCount);
  assert.ok(s.slotCount > 0);
  assert.ok(s.remainingTotal >= s.availableCount);
});

check('日期往返：parseDateStr 与 toDateStr 一致', () => {
  assert.strictEqual(app.toDateStr(app.parseDateStr('2026-02-28')), '2026-02-28');
});

console.log('\n全部 ' + passed + ' 组测试通过。');
