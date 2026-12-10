import {
  TS24_OPTIONS_MAX,
  TS24_PICK_MODELS,
  TS24_TEMPLATE_NAMES,
  ts24Abbrev,
  ts24EmailTemplateSchema,
  ts24SubjectForTeam,
  ts24TicketTemplateSchema,
  type CurrentUser,
  type Ts24EmailTemplate,
  type Ts24OptionField,
  type Ts24Pick,
  type Ts24PickField,
  type Ts24Settings,
  type Ts24TemplateKind,
  type Ts24TicketTemplate,
} from '@ts24-htkh/shared';
import { ValidationError } from '../../errors';
import type { OdooClient } from '../../integrations/ts24/odoo-client';
import type { TeamStore, Ts24TemplateStore, UserStore } from '../../unit-of-work';
import type { Ts24SessionService } from './ts24-session.service';
import { Ts24Policy } from './ts24.policy';

export interface Ts24TemplateServiceDeps {
  session: Ts24SessionService;
  odoo: () => OdooClient;
  templates: Ts24TemplateStore;
  users: UserStore;
  teams: TeamStore;
}

type Rec = { id: number; name: string };
const toPick = (r: Rec): Ts24Pick => ({ id: r.id, name: r.name });

/** Template TS24 của từng người dùng, danh mục và giá trị tự điền đọc từ Odoo. */
export class Ts24TemplateService {
  constructor(private readonly deps: Ts24TemplateServiceDeps) {}

  async settings(actor: CurrentUser): Promise<Ts24Settings> {
    Ts24Policy.assert(actor, 'ts24.use');
    const { users, teams, templates } = this.deps;
    const [team, active, saved] = await Promise.all([
      teams.list().then((l) => l.find((t) => t.id === actor.teamId)),
      actor.role === 'head' ? Promise.resolve([]) : users.listActive({}),
      templates.list(actor.id),
    ]);
    const headName = active.find((u) => u.role === 'head')?.full_name ?? '';
    const subjectName = ts24SubjectForTeam(team?.short_name ?? null);
    const N = TS24_TEMPLATE_NAMES;

    return this.deps.session.withSession(actor, async (sid, row) => {
      const odoo = this.deps.odoo();
      const byName = async (field: Ts24PickField, name: string): Promise<Ts24Pick | null> => {
        if (!name) return null;
        const r = await odoo.callKw<Rec[]>(sid, TS24_PICK_MODELS[field], 'search_read', [[['name', '=', name]]], {
          fields: ['name'],
          limit: 2,
        });
        return r.length === 1 ? toPick(r[0]!) : null;
      };
      const user = { id: row.odooUid, name: row.odooName };
      const [teamHead, t, subject, category, subCategory, tag, emailTicketType] = await Promise.all([
        actor.role === 'head' ? Promise.resolve(user) : byName('teamHead', headName),
        byName('team', N.team),
        byName('subject', subjectName),
        byName('category', N.category),
        byName('subCategory', N.subCategory),
        byName('tag', N.tag),
        byName('ticketType', N.emailTicketType),
      ]);
      const data = (k: Ts24TemplateKind) => saved.find((s) => s.kind === k)?.data ?? null;
      return {
        auto: { abbrev: ts24Abbrev(actor.fullName), user, teamHead, team: t, subject, category, subCategory, tag, emailTicketType },
        templates: {
          ticket: data('ticket') as Ts24TicketTemplate | null,
          email: data('email') as Ts24EmailTemplate | null,
        },
      };
    });
  }

  async search(actor: CurrentUser, field: Ts24PickField, q: string): Promise<Ts24Pick[]> {
    Ts24Policy.assert(actor, 'ts24.use');
    return this.deps.session.withSession(actor, async (sid) => {
      const rows = await this.deps.odoo().callKw<Rec[]>(sid, TS24_PICK_MODELS[field], 'search_read', [[['name', 'ilike', q]]], {
        fields: ['name'],
        limit: 10,
      });
      return rows.map(toPick);
    });
  }

  /** Danh sách chọn đầy đủ (tối đa TS24_OPTIONS_MAX dòng) cho một trường Template. */
  async options(actor: CurrentUser, field: Ts24OptionField): Promise<{ items: Ts24Pick[]; truncated: boolean }> {
    Ts24Policy.assert(actor, 'ts24.use');
    return this.deps.session.withSession(actor, async (sid) => {
      const rows = await this.deps.odoo().callKw<Rec[]>(sid, TS24_PICK_MODELS[field], 'search_read', [[]], {
        fields: ['name'],
        order: 'name',
        limit: TS24_OPTIONS_MAX + 1,
      });
      return { items: rows.slice(0, TS24_OPTIONS_MAX).map(toPick), truncated: rows.length > TS24_OPTIONS_MAX };
    });
  }

  async save(actor: CurrentUser, kind: Ts24TemplateKind, data: unknown): Promise<Ts24TicketTemplate | Ts24EmailTemplate> {
    Ts24Policy.assert(actor, 'ts24.use');
    const parsed = (kind === 'ticket' ? ts24TicketTemplateSchema : ts24EmailTemplateSchema).safeParse(data);
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? 'Template không hợp lệ');
    await this.deps.templates.upsert(actor.id, kind, parsed.data);
    return parsed.data;
  }
}
