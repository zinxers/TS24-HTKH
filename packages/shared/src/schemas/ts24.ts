import { z } from 'zod';
import { TS24_AUTO_FIELDS, TS24_PICK_FIELDS, type Ts24AutoField, type Ts24PickField } from '../ts24/template';

const MSG_REQUIRED = 'Vui lòng chọn Ticket Type, Tags và Team';

export const ts24LoginSchema = z.object({
  password: z
    .string('Vui lòng nhập mật khẩu TS24')
    .min(1, 'Vui lòng nhập mật khẩu TS24').max(200, 'Mật khẩu TS24 tối đa 200 ký tự'),
});

const pick = z.object({
  id: z.number().int().positive(),
  name: z
    .string()
    .max(200)
    .refine((s) => s.trim().length > 0),
});
const pickOrNull = pick.nullable();

const autoField = z.enum(TS24_AUTO_FIELDS as [Ts24AutoField, ...Ts24AutoField[]]);

const emailShape = {
  ticketType: pickOrNull,
  tag: pickOrNull,
  team: pickOrNull,
  teamHead: pickOrNull,
  user: pickOrNull,
  subject: pickOrNull,
  category: pickOrNull,
  subCategory: pickOrNull,
  manual: z.array(autoField).default([]),
};

// Ba ô đầu (Ticket Type, Tags, Team) bắt buộc, giống ts24SaveDefaults_.
const needThree = (v: { ticketType: unknown; tag: unknown; team: unknown }) =>
  v.ticketType !== null && v.tag !== null && v.team !== null;
const THREE = { message: MSG_REQUIRED, path: ['ticketType'] };

export const ts24EmailTemplateSchema = z
  .object(emailShape)
  .refine(needThree, THREE)
  .refine((v) => !v.manual.includes('abbrev'), { message: 'Trường tự điền không hợp lệ', path: ['manual'] });

// Như bản cũ (Ts24.html): bắt buộc, chỉ A-Z không dấu, 1–20 chữ.
export const ts24AbbrevSchema = z.string().regex(/^[A-Z]{1,20}$/, 'Chỉ chữ cái A-Z không dấu, tối đa 20 chữ');

export const ts24TicketTemplateSchema = z
  .object({
    ...emailShape,
    kenhCode: z.enum(['C', 'PI']),
    abbrev: ts24AbbrevSchema,
    nhom: z.string().max(50, 'Nhóm tối đa 50 ký tự'),
    logNote: z.string().max(4000, 'Ghi chú tối đa 4000 ký tự'),
  })
  .refine(needThree, THREE)
  .refine((v) => !v.manual.includes('ticketType'), { message: 'Trường tự điền không hợp lệ', path: ['manual'] });

export const ts24SearchSchema = z.object({
  field: z.enum(TS24_PICK_FIELDS as [Ts24PickField, ...Ts24PickField[]]),
  q: z.string().trim().min(1).max(100),
});

export { pick as ts24Pick };
