// ============================================================
//  ApiService — Capa de comunicación y mapeo contra Supabase
// ============================================================

import { getSupabaseClient } from '../config/supabase.js';
import { DEFAULT_MODULE_SCHEDULE, ModuleScheduleService } from './ModuleScheduleService.js';

export class ApiService {
  /**
   * @param {import('./StateStore.js').StateStore} store
   */
  constructor(store) {
    this.store = store;
    this.supabase = getSupabaseClient();
  }

  /**
   * Carga de forma segura la sección oficial del alumno + calendario de módulos.
   * Nunca lanza error si aún no existe una sección oficial para ese nombre.
   */
  async _resolveStudentSectionContext(sectionName) {
    let schedule = this.store.moduleSchedule?.length ? this.store.moduleSchedule : DEFAULT_MODULE_SCHEDULE;
    let vacations = this.store.cachedVacations || [];
    try {
      const [{ data: schedData }, { data: vacData }] = await Promise.all([
        this.supabase.from('module_schedule').select('*').order('module_number', { ascending: true }),
        this.supabase.from('vacations').select('*').order('start_date', { ascending: true })
      ]);
      if (schedData && schedData.length) {
        schedule = schedData;
        this.store.moduleSchedule = schedData;
      }
      if (Array.isArray(vacData)) {
        vacations = vacData;
        this.store.cachedVacations = vacData;
      }
    } catch { /* fallback a valores en caché/default */ }

    const activeVacation = ModuleScheduleService.getActiveVacation(vacations, sectionName || '');
    const upcomingVacation = ModuleScheduleService.getUpcomingVacation(vacations, sectionName || '');

    if (!sectionName) {
      this.store.studentSectionInfo = { section: null, progress: null, activeVacation, upcomingVacation };
      return { section: null, schedule, vacations };
    }

    try {
      const { data: sec } = await this.supabase
        .from('sections')
        .select('*')
        .eq('name', sectionName)
        .maybeSingle();
      if (sec) {
        const progress = ModuleScheduleService.computeEffectiveProgress(sec, schedule, new Date(), vacations);
        this.store.studentSectionInfo = { section: sec, progress, activeVacation, upcomingVacation };
        return { section: sec, schedule, vacations };
      }
    } catch { /* fallback sin auto-unlock */ }

    this.store.studentSectionInfo = { section: null, progress: null, activeVacation, upcomingVacation };
    return { section: null, schedule, vacations };
  }

  async request(method, endpoint, body) {
    try {
      const isStudent = this.store.isStudent;
      const email = this.store.currentUser?.email;

      // === AUTH ===
      if (endpoint === '/api/auth/login') {
        const { data, error } = await this.supabase.auth.signInWithPassword({
          email: body.email,
          password: body.password
        });
        if (error) throw new Error('Correo o contraseña incorrectos');
        const { data: p } = await this.supabase
          .from('profiles')
          .select('*')
          .eq('email', body.email.toLowerCase())
          .single();
        return { token: data.session.access_token, user: { ...p, allowedExams: p.allowed_exams || [] } };
      }

      if (endpoint === '/api/auth/register') {
        const { data, error } = await this.supabase.auth.signUp({
          email: body.email,
          password: body.password
        });
        if (error) {
          if (error.message.includes('already registered') || error.message.includes('User already registered')) {
            const { data: loginData, error: loginErr } = await this.supabase.auth.signInWithPassword({
              email: body.email,
              password: body.password
            });
            if (loginErr) throw new Error('El correo ya está registrado. Usa otro correo o contacta al administrador.');
            await this.supabase.from('profiles').upsert(
              { email: body.email.toLowerCase(), name: body.name, role: 'student', section: '', allowed_exams: [] },
              { onConflict: 'email' }
            );
            return {
              token: loginData.session.access_token,
              user: { email: body.email.toLowerCase(), name: body.name, role: 'student', allowedExams: [] }
            };
          }
          throw new Error(error.message);
        }
        await this.supabase.from('profiles').insert({
          email: body.email.toLowerCase(),
          name: body.name,
          role: 'student',
          section: '',
          allowed_exams: []
        });
        return {
          token: data.session?.access_token,
          user: { email: body.email.toLowerCase(), name: body.name, role: 'student', allowedExams: [] }
        };
      }

      if (endpoint === '/api/auth/me') {
        const { data: { user } } = await this.supabase.auth.getUser();
        if (!user) throw new Error('Sesión expirada');
        const { data: p } = await this.supabase.from('profiles').select('*').eq('email', user.email).single();
        return { ...p, allowedExams: p.allowed_exams || [] };
      }

      if (endpoint === '/api/auth/password') {
        const { error } = await this.supabase.auth.updateUser({ password: body.newPass });
        if (error) throw new Error(error.message);
        return { ok: true };
      }

      // === VACATIONS ===
      if (endpoint === '/api/vacations' && method === 'GET') {
        const { data, error } = await this.supabase
          .from('vacations')
          .select('*')
          .order('start_date', { ascending: true });
        if (error) throw error;
        this.store.cachedVacations = data || [];
        return this.store.cachedVacations;
      }

      if (endpoint === '/api/vacations' && method === 'POST') {
        const id = 'vac-' + Date.now();
        const payload = {
          id,
          title: body.title,
          start_date: body.start_date,
          end_date: body.end_date,
          section_name: body.section_name || '',
          created_by: email || ''
        };
        const { data, error } = await this.supabase.from('vacations').insert(payload).select().single();
        if (error) throw error;
        return data;
      }

      if (endpoint.startsWith('/api/vacations/') && method === 'PUT') {
        const id = decodeURIComponent(endpoint.split('/')[3]);
        const { data, error } = await this.supabase
          .from('vacations')
          .update({
            title: body.title,
            start_date: body.start_date,
            end_date: body.end_date,
            section_name: body.section_name || ''
          })
          .eq('id', id)
          .select()
          .single();
        if (error) throw error;
        return data;
      }

      if (endpoint.startsWith('/api/vacations/') && method === 'DELETE') {
        const id = decodeURIComponent(endpoint.split('/')[3]);
        const { error } = await this.supabase.from('vacations').delete().eq('id', id);
        if (error) throw error;
        return { ok: true };
      }

      // === SECTIONS & MODULE SCHEDULE ===
      if (endpoint === '/api/module-schedule' && method === 'GET') {
        const { data, error } = await this.supabase
          .from('module_schedule')
          .select('*')
          .order('module_number', { ascending: true });
        if (error) throw error;
        const list = (data && data.length) ? data : [...DEFAULT_MODULE_SCHEDULE];
        this.store.moduleSchedule = list;
        return list;
      }

      if (endpoint === '/api/module-schedule' && method === 'PUT') {
        const items = (body?.modules || []).map(m => ({
          module_number: Number(m.module_number),
          title: m.title || `Módulo ${m.module_number}`,
          weeks: Math.max(1, Number(m.weeks) || 3),
          updated_at: new Date().toISOString()
        }));
        const { error } = await this.supabase
          .from('module_schedule')
          .upsert(items, { onConflict: 'module_number' });
        if (error) throw error;
        this.store.moduleSchedule = items;
        return { ok: true };
      }

      if (endpoint === '/api/sections' && method === 'GET') {
        const { data, error } = await this.supabase
          .from('sections')
          .select('*')
          .order('name', { ascending: true });
        if (error) throw error;
        this.store.cachedSections = data || [];
        return this.store.cachedSections;
      }

      if (endpoint === '/api/sections' && method === 'POST') {
        const id = 'sec-' + Date.now();
        const payload = {
          id,
          name: body.name,
          teacher_email: body.teacher_email || '',
          current_module: Number(body.current_module) || 1,
          current_week: Number(body.current_week) || 1,
          week_started_at: body.week_started_at || ModuleScheduleService.todayISO(),
          auto_advance: body.auto_advance !== false,
          unlock_mode: body.unlock_mode || 'up_to_current',
          auto_unlock_enabled: body.auto_unlock_enabled !== false,
          updated_at: new Date().toISOString()
        };
        const { data, error } = await this.supabase.from('sections').insert(payload).select().single();
        if (error) {
          if (error.message.includes('duplicate') || error.code === '23505') {
            throw new Error('Ya existe una sección oficial con ese nombre.');
          }
          throw error;
        }
        return data;
      }

      if (endpoint === '/api/sections/assign-students' && method === 'PUT') {
        const { sectionName, emails, start_module } = body || {};
        if (!Array.isArray(emails) || emails.length === 0) return { ok: true, updated: 0 };
        const updateData = { section: sectionName };
        if (start_module !== undefined) {
          updateData.start_module = start_module ? Number(start_module) : null;
          updateData.section_joined_at = start_module ? ModuleScheduleService.todayISO() : null;
        }
        const { error } = await this.supabase
          .from('profiles')
          .update(updateData)
          .in('email', emails);
        if (error) throw error;
        return { ok: true, updated: emails.length };
      }

      if (endpoint.startsWith('/api/sections/') && method === 'PUT') {
        const id = decodeURIComponent(endpoint.split('/')[3]);
        const oldName = body?.previous_name;
        const updatePayload = { ...body, updated_at: new Date().toISOString() };
        delete updatePayload.previous_name;

        const { data, error } = await this.supabase
          .from('sections')
          .update(updatePayload)
          .eq('id', id)
          .select()
          .single();
        if (error) throw error;

        // Si se renombró la sección, actualizar también el campo section de sus alumnos
        if (oldName && updatePayload.name && oldName !== updatePayload.name) {
          await this.supabase
            .from('profiles')
            .update({ section: updatePayload.name })
            .eq('section', oldName);
        }
        return data;
      }

      if (endpoint.startsWith('/api/sections/') && method === 'DELETE') {
        const id = decodeURIComponent(endpoint.split('/')[3]);
        const { error } = await this.supabase.from('sections').delete().eq('id', id);
        if (error) throw error;
        return { ok: true };
      }

      // === USERS ===
      if (endpoint === '/api/users' && method === 'GET') {
        let q = this.supabase.from('profiles').select('*');
        if (!this.store.isSuperAdmin) q = q.eq('role', 'student');
        else q = q.neq('role', 'superadmin');
        const { data, error } = await q;
        if (error) throw error;
        return data.map(u => ({ ...u, allowedExams: u.allowed_exams || [] }));
      }

      if (endpoint.startsWith('/api/users/') && method === 'PUT') {
        const split = endpoint.split('/');
        const targetEmail = decodeURIComponent(split[3]);
        const action = split[4];
        let err = null;
        if (action === 'role') {
          const { error } = await this.supabase.from('profiles').update({ role: body.role }).eq('email', targetEmail);
          err = error;
        }
        if (action === 'section') {
          const updateData = { section: body.section };
          if (body.start_module !== undefined) {
            updateData.start_module = body.start_module ? Number(body.start_module) : null;
          }
          if (body.section_joined_at !== undefined) {
            updateData.section_joined_at = body.section_joined_at || null;
          }
          const { error } = await this.supabase.from('profiles').update(updateData).eq('email', targetEmail);
          err = error;
        }
        if (action === 'permissions') {
          const { error } = await this.supabase.from('profiles').update({ allowed_exams: body.allowedExams }).eq('email', targetEmail);
          err = error;
        }
        if (err) throw err;
        return { ok: true };
      }

      if (endpoint.startsWith('/api/users/') && method === 'DELETE') {
        const targetEmail = decodeURIComponent(endpoint.split('/')[3]);
        await this.supabase.from('profiles').delete().eq('email', targetEmail);
        await this.supabase.from('logs').delete().eq('student_email', targetEmail);
        try {
          await this.supabase.rpc('delete_auth_user_by_email', { target_email: targetEmail });
        } catch (authErr) {
          console.warn('delete_auth_user_by_email RPC:', authErr.message);
        }
        return { ok: true };
      }

      // === EXAMS ===
      if (endpoint === '/api/exams' && method === 'GET') {
        const { data: exams, error } = await this.supabase.from('exams').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        if (isStudent) {
          const { data: profile } = await this.supabase
            .from('profiles')
            .select('allowed_exams, section, start_module, section_joined_at')
            .eq('email', email)
            .single();
          const freshAllowed = profile?.allowed_exams || [];
          const freshSection = profile?.section || '';
          if (this.store.currentUser) {
            this.store.currentUser.section = freshSection;
            this.store.currentUser.allowedExams = freshAllowed;
            this.store.currentUser.start_module = profile?.start_module ?? null;
            this.store.currentUser.section_joined_at = profile?.section_joined_at ?? null;
          }

          const [{ section: secObj, schedule, vacations }, { data: logs }] = await Promise.all([
            this._resolveStudentSectionContext(freshSection),
            this.supabase.from('logs').select('exam_id').eq('student_email', email)
          ]);

          return exams.map(e => {
            const manualAllowed = freshAllowed.includes(e.id);
            const autoAllowed = ModuleScheduleService.isExamAutoUnlocked(e.title, secObj, schedule, profile, new Date(), vacations);
            e.allowed = manualAllowed || autoAllowed;
            e.auto_unlocked = autoAllowed;
            e.attempts_used = (logs || []).filter(l => l.exam_id === e.id).length;
            return e;
          });
        }
        return exams;
      }

      if (endpoint.match(/^\/api\/exams\/([^/]+)$/) && method === 'GET') {
        const id = endpoint.split('/')[3];
        const { data: exam, error } = await this.supabase.from('exams').select('*').eq('id', id).single();
        if (error) throw error;
        if (isStudent) {
          const { data: profile } = await this.supabase
            .from('profiles')
            .select('allowed_exams, section, start_module, section_joined_at')
            .eq('email', email)
            .single();
          const freshAllowed = profile?.allowed_exams || [];
          const freshSection = profile?.section || '';
          const [{ section: secObj, schedule, vacations }, { count }] = await Promise.all([
            this._resolveStudentSectionContext(freshSection),
            this.supabase
              .from('logs')
              .select('*', { count: 'exact', head: true })
              .eq('student_email', email)
              .eq('exam_id', id)
          ]);
          const manualAllowed = freshAllowed.includes(id);
          const autoAllowed = ModuleScheduleService.isExamAutoUnlocked(exam.title, secObj, schedule, profile, new Date(), vacations);
          exam.attempts_used = count || 0;
          exam.allowed = manualAllowed || autoAllowed;
        }
        return exam;
      }

      if (endpoint === '/api/exams' && method === 'POST') {
        const id = 'exam-' + Date.now();
        await this.supabase.from('exams').insert({ id, ...body });
        return { id };
      }

      if (endpoint.match(/^\/api\/exams\/([^/]+)$/) && method === 'PUT') {
        const id = endpoint.split('/')[3];
        await this.supabase.from('exams').update(body).eq('id', id);
        return { ok: true };
      }

      if (endpoint.match(/^\/api\/exams\/([^/]+)$/) && method === 'DELETE') {
        const id = endpoint.split('/')[3];
        await this.supabase.from('exams').delete().eq('id', id);
        await this.supabase.from('logs').delete().eq('exam_id', id);
        return { ok: true };
      }

      // === LOGS ===
      if (endpoint === '/api/logs' && method === 'POST') {
        await this.supabase.from('logs').insert({
          student_email: email,
          exam_id: body.examId,
          score: body.score,
          pct: body.pct
        });
        return { ok: true };
      }

      if (endpoint === '/api/logs' && method === 'GET') {
        let q = this.supabase.from('logs').select('*').order('date', { ascending: false });
        if (isStudent) q = q.eq('student_email', email);
        const { data, error } = await q;
        if (error) throw error;
        return data;
      }

      // === LESSONS ===
      if (endpoint === '/api/lessons' && method === 'GET') {
        let q = this.supabase
          .from('lessons')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true });
        if (isStudent) q = q.eq('published', true);
        const { data, error } = await q;
        if (error) throw error;
        const allLessons = data || [];
        if (!isStudent) {
          this.store.cachedLessons = allLessons;
          return allLessons;
        }

        // Alumno: visibles mientras cursa el módulo + módulos cursados + módulos de exámenes permitidos manualmente
        const { data: profile } = await this.supabase
          .from('profiles')
          .select('allowed_exams, section, start_module, section_joined_at')
          .eq('email', email)
          .single();
        const allowed = profile?.allowed_exams || this.store.currentUser?.allowedExams || [];
        const freshSection = profile?.section || this.store.currentUser?.section || '';

        const [{ section: secObj, schedule, vacations }, { data: exams }] = await Promise.all([
          this._resolveStudentSectionContext(freshSection),
          this.supabase.from('exams').select('id, title')
        ]);

        const allowedModNums = new Set(
          (exams || [])
            .filter(e => allowed.includes(e.id))
            .map(e => ModuleScheduleService.extractModuleNumber(e.title))
            .filter(n => n !== null)
        );

        const filtered = allLessons.filter(l => {
          const modNum = parseInt(String(l.module_id || ''), 10);
          if (Number.isNaN(modNum)) return true;
          return allowedModNums.has(modNum) ||
            ModuleScheduleService.isMaterialAutoUnlocked(`Módulo ${modNum}`, secObj, schedule, profile, new Date(), vacations);
        });
        this.store.cachedLessons = filtered;
        return filtered;
      }

      if (endpoint === '/api/lessons' && method === 'POST') {
        const modNum = String(body.module_id || '1').trim();
        const slug = String(body.unit || 'unidad').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const id = `lesson-${modNum}-${slug}-${Date.now()}`;
        const payload = {
          id,
          module_id: modNum,
          unit: body.unit || 'Unidad 1',
          title: body.title,
          latex_content: body.latex_content || '',
          html_content: body.html_content || '',
          content_format: body.content_format || 'studio',
          published: body.published !== false,
          sort_order: Number(body.sort_order) || 0,
          author_email: email || '',
          updated_at: new Date().toISOString()
        };
        const { data, error } = await this.supabase.from('lessons').insert(payload).select().single();
        if (error) throw error;
        return data;
      }

      if (endpoint.startsWith('/api/lessons/') && method === 'PUT') {
        const id = decodeURIComponent(endpoint.split('/')[3]);
        const payload = {
          ...body,
          updated_at: new Date().toISOString()
        };
        const { data, error } = await this.supabase.from('lessons').update(payload).eq('id', id).select().single();
        if (error) throw error;
        return data;
      }

      if (endpoint.startsWith('/api/lessons/') && method === 'DELETE') {
        const id = decodeURIComponent(endpoint.split('/')[3]);
        const { error } = await this.supabase.from('lessons').delete().eq('id', id);
        if (error) throw error;
        return { ok: true };
      }

      // === MATERIAL ===
      if (endpoint === '/api/material' && method === 'GET') {
        const { data } = await this.supabase.from('material').select('*').order('sort_order', { ascending: true });
        if (!isStudent) return data || [];

        const { data: profile } = await this.supabase
          .from('profiles')
          .select('allowed_exams, section, start_module, section_joined_at')
          .eq('email', email)
          .single();
        const allowed = profile?.allowed_exams || this.store.currentUser?.allowedExams || [];
        const freshSection = profile?.section || this.store.currentUser?.section || '';

        const [{ section: secObj, schedule, vacations }, { data: exams }] = await Promise.all([
          this._resolveStudentSectionContext(freshSection),
          this.supabase.from('exams').select('id, title')
        ]);

        const allowedTitles = new Set(
          (exams || []).filter(e => allowed.includes(e.id)).map(e => e.title)
        );

        return (data || []).filter(m =>
          allowedTitles.has(m.title) || ModuleScheduleService.isMaterialAutoUnlocked(m.title, secObj, schedule, profile, new Date(), vacations)
        );
      }

      if (endpoint === '/api/material' && method === 'POST') {
        const id = 'mat-' + Date.now();
        await this.supabase.from('material').insert({ id, ...body });
        return { id };
      }

      if (endpoint.startsWith('/api/material/') && method === 'PUT') {
        const id = endpoint.split('/')[3];
        await this.supabase.from('material').update(body).eq('id', id);
        return { ok: true };
      }

      if (endpoint.startsWith('/api/material/') && method === 'DELETE') {
        const id = endpoint.split('/')[3];
        await this.supabase.from('material').delete().eq('id', id);
        return { ok: true };
      }

      // === ANNOUNCEMENTS ===
      if (endpoint === '/api/announcements' && method === 'GET') {
        let q = this.supabase.from('announcements').select('*').order('created_at', { ascending: false });
        if (isStudent) q = q.eq('active', true);
        const { data } = await q;
        return data || [];
      }

      if (endpoint === '/api/announcements' && method === 'POST') {
        const id = 'ann-' + Date.now();
        await this.supabase.from('announcements').insert({ id, ...body, created_by: email });
        return { id };
      }

      if (endpoint.startsWith('/api/announcements/') && method === 'PUT') {
        const id = endpoint.split('/')[3];
        await this.supabase.from('announcements').update(body).eq('id', id);
        return { ok: true };
      }

      if (endpoint.startsWith('/api/announcements/') && method === 'DELETE') {
        const id = endpoint.split('/')[3];
        await this.supabase.from('announcements').delete().eq('id', id);
        return { ok: true };
      }

      // === MESSAGES / TEACHERS ===
      if (endpoint === '/api/teachers' && method === 'GET') {
        const { data } = await this.supabase
          .from('profiles')
          .select('name, email, role')
          .in('role', ['admin', 'superadmin'])
          .order('name');
        return data || [];
      }

      if (endpoint.startsWith('/api/messages/') && method === 'GET') {
        const type = endpoint.split('/')[3];
        if (type === 'inbox') {
          const { data: msgs } = await this.supabase
            .from('messages')
            .select('*')
            .eq('to_email', email)
            .order('created_at', { ascending: false });
          if (!msgs || msgs.length === 0) return [];
          const senderEmails = [...new Set(msgs.map(m => m.from_email))];
          const { data: profiles } = await this.supabase
            .from('profiles')
            .select('name, section, email')
            .in('email', senderEmails);
          const profileMap = {};
          (profiles || []).forEach(p => { profileMap[p.email] = p; });
          return msgs.map(m => ({
            ...m,
            from_name: profileMap[m.from_email]?.name || m.from_email,
            from_section: profileMap[m.from_email]?.section || ''
          }));
        }
        if (type === 'unread') {
          const { count } = await this.supabase
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .eq('to_email', email)
            .eq('is_read', false)
            .eq('archived', false);
          return { count: count || 0 };
        }
      }

      if (endpoint === '/api/messages' && method === 'POST') {
        await this.supabase.from('messages').insert({ ...body, from_email: email });
        return { ok: true };
      }

      if (endpoint.startsWith('/api/messages/') && method === 'PUT') {
        const split = endpoint.split('/');
        const id = split[3];
        const action = split[4];
        if (action === 'read') {
          await this.supabase.from('messages').update({ is_read: true }).eq('id', id);
        }
        if (action === 'archive') {
          const archiveValue = body?.archived !== undefined ? body.archived : true;
          await this.supabase.from('messages').update({ archived: archiveValue }).eq('id', id);
        }
        return { ok: true };
      }

      if (endpoint === '/api/messages/bulk' && method === 'DELETE') {
        const { ids, all, archived } = body || {};
        let q = this.supabase.from('messages').delete().eq('to_email', email);
        if (all) {
          if (archived !== undefined) q = q.eq('archived', archived);
        } else if (Array.isArray(ids) && ids.length) {
          q = q.in('id', ids);
        }
        await q;
        return { ok: true };
      }

      if (endpoint.startsWith('/api/messages/') && method === 'DELETE') {
        const id = endpoint.split('/')[3];
        await this.supabase.from('messages').delete().eq('id', id).eq('to_email', email);
        return { ok: true };
      }

      // === ANALYTICS & LEADERBOARD ===
      if (endpoint === '/api/leaderboard' && method === 'GET') {
        const { data: logs } = await this.supabase.from('logs').select('*');
        const { data: users } = await this.supabase.from('profiles').select('*').eq('role', 'student');
        const stats = {};
        (users || []).forEach(u => {
          stats[u.email] = { name: u.name, email: u.email, section: u.section, attempts: 0, sum: 0, best_pct: 0 };
        });
        (logs || []).forEach(l => {
          const st = stats[l.student_email];
          if (st) {
            st.attempts++;
            st.sum += l.pct;
            if (l.pct > st.best_pct) st.best_pct = l.pct;
          }
        });
        return Object.values(stats)
          .filter(s => s.attempts > 0)
          .map(s => ({ ...s, avg_pct: Math.round((s.sum / s.attempts) * 10) / 10 }))
          .sort((a, b) => b.avg_pct - a.avg_pct)
          .slice(0, 50);
      }

      if (endpoint === '/api/analytics' && method === 'GET') {
        const { data: exams } = await this.supabase.from('exams').select('*');
        const { data: logs } = await this.supabase.from('logs').select('*').order('date', { ascending: false });

        const safeExams = exams || [];
        const safeLogs = logs || [];

        const avgByExam = safeExams.map(e => {
          const examLogs = safeLogs.filter(l => l.exam_id === e.id);
          const avg = examLogs.length ? Math.round(examLogs.reduce((a, l) => a + l.pct, 0) / examLogs.length) : 0;
          return { title: e.title, description: e.description || '', avg, attempts: examLogs.length, id: e.id };
        }).filter(e => e.attempts > 0);

        const dist = { excellent: 0, good: 0, needsWork: 0, failing: 0 };
        safeLogs.forEach(l => {
          if (l.pct >= 90) dist.excellent++;
          else if (l.pct >= 70) dist.good++;
          else if (l.pct >= 40) dist.needsWork++;
          else dist.failing++;
        });

        const dailyMap = {};
        const now = new Date();
        for (let i = 29; i >= 0; i--) {
          dailyMap[new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10)] = 0;
        }
        safeLogs.forEach(l => {
          const day = l.date.slice(0, 10);
          if (dailyMap[day] !== undefined) dailyMap[day]++;
        });
        const timeline = Object.entries(dailyMap).map(([date, count]) => ({ date, count }));

        const hardest = [];
        safeExams.forEach(e => {
          const qs = e.questions || [];
          const examLogs = safeLogs.filter(l => l.exam_id === e.id);
          if (examLogs.length < 2) return;
          const examAvg = Math.round(examLogs.reduce((a, l) => a + l.pct, 0) / examLogs.length);
          qs.forEach((q, idx) => {
            hardest.push({
              examTitle: e.title,
              questionNum: idx + 1,
              questionText: q.text,
              examAvg,
              attempts: examLogs.length
            });
          });
        });
        hardest.sort((a, b) => a.examAvg - b.examAvg);

        return {
          avgByExam,
          distribution: dist,
          timeline,
          hardestQuestions: hardest.slice(0, 10),
          totalLogs: safeLogs.length,
          totalExams: safeExams.length
        };
      }

      throw new Error('Endpoint no implementado en Supabase: ' + method + ' ' + endpoint);
    } catch (err) {
      throw new Error(err.message || String(err));
    }
  }
}
