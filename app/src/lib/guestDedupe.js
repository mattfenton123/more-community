import { extractInternalEmail } from './profileSanitize';

/**
 * Finds an existing user (full Auth Member first, then existing guest/subscriber row)
 * matching `cleanEmail` so Guest RSVP and Subscriber flows never create duplicate
 * user records for the same email address.
 */
export async function findExistingUserByEmail(db, cleanEmail, hasServiceRole = false) {
  const target = String(cleanEmail || '').trim().toLowerCase();
  if (!target) return null;

  // 0. Fast O(1) lookup via private.user_email_index RPC (service role only)
  if (hasServiceRole && typeof db?.rpc === 'function') {
    try {
      const { data: idxRows, error: idxErr } = await db.rpc('find_user_id_by_email', {
        p_email: target,
      });
      const hit = Array.isArray(idxRows) ? idxRows[0] : idxRows;
      if (!idxErr && hit?.user_id) {
        if (hit.is_member) {
          return { id: hit.user_id, isMember: true };
        }
        const { data: existingUser } = await db
          .from('users')
          .select('id, name, role, bio, interests')
          .eq('id', hit.user_id)
          .maybeSingle();
        return { id: hit.user_id, isMember: false, existingUser: existingUser || null };
      }
    } catch (err) {
      console.warn('[UserDedupe] Email index RPC warning:', err?.message || err);
    }
  }

  // 1. Prefer an existing full Supabase Auth Member account (requires service role key)
  if (hasServiceRole && db?.auth?.admin?.listUsers) {
    try {
      let page = 1;
      const perPage = 200;
      while (page <= 10) {
        const { data, error } = await db.auth.admin.listUsers({ page, perPage });
        if (error || !data?.users?.length) break;
        const match = data.users.find(
          (u) => String(u.email || '').trim().toLowerCase() === target
        );
        if (match?.id) {
          return { id: match.id, isMember: true };
        }
        if (data.users.length < perPage) break;
        page++;
      }
    } catch (err) {
      console.warn('[UserDedupe] Auth email lookup warning:', err?.message || err);
    }
  }

  // 2. Check existing guest/subscriber rows in public.users
  try {
    const { data: guestRows } = await db
      .from('users')
      .select('id, name, role, bio, interests')
      .or('id.like.guest_%,id.like.sub_%');

    const match = (guestRows || []).find(
      (row) => extractInternalEmail(row).toLowerCase() === target
    );
    if (match?.id) {
      return { id: match.id, isMember: false, existingUser: match };
    }
  } catch (err) {
    console.warn('[UserDedupe] Guest email lookup warning:', err?.message || err);
  }

  return null;
}
