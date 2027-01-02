-- =====================================================================
-- Suivi des cours ENSUP : schéma Supabase (schéma public)
-- Extrait en lecture seule de la base de production (projet elwmavmjbawzfeahygxg)
-- le 2026-12-17 depuis le catalogue Postgres. Aucune donnée n'est incluse.
--
-- Rôles applicatifs (table profils) :
--   EN_ATTENTE  inscrit, ne voit rien
--   ASSISTANT   ses niveaux (profil_niveaux)
--   DIRECTION   tout ; ADMIN tout + gestion du rôle ADMIN
-- Les professeurs n'ont pas de compte : ils passent par un lien personnel
-- (profs.jeton) et les fonctions prof_portail / prof_enregistrer, ouvertes à anon.
--
-- Ordre : tables, clés étrangères, index, fonctions, droits, triggers, RLS.
-- Les fonctions sont ordonnées selon leurs dépendances (et non par ordre alphabétique)
-- pour que le script puisse être rejoué sur une base vide.
-- =====================================================================

set search_path = public, extensions;

-- ------------------------------------------------------------------ tables

create table public.profils (
  id uuid not null,
  email text not null,
  nom text default ''::text not null,
  role text default 'EN_ATTENTE'::text not null,
  created_at timestamp with time zone default now() not null,
  constraint profils_pkey PRIMARY KEY (id),
  constraint profils_role_check CHECK ((role = ANY (ARRAY['EN_ATTENTE'::text, 'ASSISTANT'::text, 'DIRECTION'::text, 'ADMIN'::text])))
);

create table public.niveaux (
  id uuid default gen_random_uuid() not null,
  code text not null,
  libelle text default ''::text not null,
  type_semaine text default 'LUN-SAM'::text not null,
  ordre integer default 0 not null,
  constraint niveaux_code_key UNIQUE (code),
  constraint niveaux_pkey PRIMARY KEY (id),
  constraint niveaux_type_semaine_check CHECK ((type_semaine = ANY (ARRAY['LUN-SAM'::text, 'SAM-DIM'::text])))
);

create table public.profil_niveaux (
  profil_id uuid not null,
  niveau_id uuid not null,
  constraint profil_niveaux_pkey PRIMARY KEY (profil_id, niveau_id)
);

create table public.semestres (
  id uuid default gen_random_uuid() not null,
  niveau_id uuid not null,
  annee text not null,
  nom text not null,
  date_debut date,
  date_fin date,
  ordre integer default 0 not null,
  constraint semestres_check CHECK (((date_fin IS NULL) OR (date_debut IS NULL) OR (date_fin >= date_debut))),
  constraint semestres_niveau_id_annee_nom_key UNIQUE (niveau_id, annee, nom),
  constraint semestres_pkey PRIMARY KEY (id)
);

create table public.groupes (
  id uuid default gen_random_uuid() not null,
  niveau_id uuid not null,
  nom text not null,
  constraint groupes_niveau_id_nom_key UNIQUE (niveau_id, nom),
  constraint groupes_pkey PRIMARY KEY (id)
);

create table public.modules (
  id uuid default gen_random_uuid() not null,
  intitule text not null,
  volume_defaut numeric default 20 not null,
  constraint modules_intitule_key UNIQUE (intitule),
  constraint modules_pkey PRIMARY KEY (id),
  constraint modules_volume_defaut_check CHECK ((volume_defaut > (0)::numeric))
);

create table public.profs (
  id uuid default gen_random_uuid() not null,
  civilite text default 'M.'::text not null,
  nom text not null,
  prenom text default ''::text not null,
  telephone text default ''::text not null,
  actif boolean default true not null,
  jeton uuid default gen_random_uuid() not null,
  constraint profs_jeton_key UNIQUE (jeton),
  constraint profs_pkey PRIMARY KEY (id)
);

create table public.affectations (
  id uuid default gen_random_uuid() not null,
  semestre_id uuid not null,
  groupe_id uuid not null,
  module_id uuid not null,
  prof_id uuid not null,
  filieres text default ''::text not null,
  volume numeric default 20 not null,
  heures_seance numeric default 3 not null,
  effectif integer,
  date_debut date,
  date_fin date,
  constraint affectations_dates_check CHECK (((date_fin IS NULL) OR (date_debut IS NULL) OR (date_fin >= date_debut))),
  constraint affectations_effectif_check CHECK ((effectif >= 0)),
  constraint affectations_heures_seance_check CHECK (((heures_seance > (0)::numeric) AND (heures_seance <= (12)::numeric))),
  constraint affectations_pkey PRIMARY KEY (id),
  constraint affectations_semestre_id_groupe_id_module_id_filieres_key UNIQUE (semestre_id, groupe_id, module_id, filieres),
  constraint affectations_volume_check CHECK ((volume > (0)::numeric))
);

create table public.semaines (
  niveau_id uuid not null,
  semaine date not null,
  statut text default 'BROUILLON'::text not null,
  commentaire text default ''::text not null,
  soumise_par uuid,
  soumise_le timestamp with time zone,
  verifiee_par uuid,
  verifiee_le timestamp with time zone,
  constraint semaines_pkey PRIMARY KEY (niveau_id, semaine),
  constraint semaines_statut_check CHECK ((statut = ANY (ARRAY['BROUILLON'::text, 'SOUMISE'::text, 'VERIFIEE'::text, 'A_CORRIGER'::text])))
);

create table public.seances (
  id uuid default gen_random_uuid() not null,
  affectation_id uuid not null,
  semaine date not null,
  type text default 'COURS'::text not null,
  heures numeric default 0 not null,
  contenu text default ''::text not null,
  objectif text default ''::text not null,
  obs_prof text default 'NEANT'::text not null,
  obs_classe text default 'NEANT'::text not null,
  actions text default 'RAS'::text not null,
  presents integer,
  effectif integer,
  saisi_par uuid default auth.uid(),
  updated_at timestamp with time zone default now() not null,
  seance smallint default 1 not null,
  jour date,
  prof_le timestamp with time zone,
  constraint seances_affectation_semaine_seance_key UNIQUE (affectation_id, semaine, seance),
  constraint seances_check CHECK (((presents IS NULL) OR (effectif IS NULL) OR (presents <= effectif))),
  constraint seances_effectif_check CHECK ((effectif >= 0)),
  constraint seances_heures_check CHECK (((heures >= (0)::numeric) AND (heures <= (12)::numeric))),
  constraint seances_pkey PRIMARY KEY (id),
  constraint seances_presents_check CHECK ((presents >= 0)),
  constraint seances_sans_heures_check CHECK (((type <> ALL (ARRAY['ANNULE'::text, 'DEPROGRAMME'::text])) OR (heures = (0)::numeric))),
  constraint seances_seance_check CHECK (((seance >= 1) AND (seance <= 6))),
  constraint seances_type_check CHECK ((type = ANY (ARRAY['PRISE DE CONTACT'::text, 'COURS'::text, 'TD/TP'::text, 'EVALUATION'::text, 'EXAMEN'::text, 'RATTRAPAGE'::text, 'ANNULE'::text, 'DEPROGRAMME'::text, 'TERRAIN'::text])))
);

-- ------------------------------------------------------------------ clés étrangères

alter table public.profils add constraint profils_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.profil_niveaux add constraint profil_niveaux_niveau_id_fkey FOREIGN KEY (niveau_id) REFERENCES public.niveaux(id) ON DELETE CASCADE;
alter table public.profil_niveaux add constraint profil_niveaux_profil_id_fkey FOREIGN KEY (profil_id) REFERENCES public.profils(id) ON DELETE CASCADE;
alter table public.semestres add constraint semestres_niveau_id_fkey FOREIGN KEY (niveau_id) REFERENCES public.niveaux(id) ON DELETE CASCADE;
alter table public.groupes add constraint groupes_niveau_id_fkey FOREIGN KEY (niveau_id) REFERENCES public.niveaux(id) ON DELETE CASCADE;
alter table public.affectations add constraint affectations_groupe_id_fkey FOREIGN KEY (groupe_id) REFERENCES public.groupes(id) ON DELETE CASCADE;
alter table public.affectations add constraint affectations_module_id_fkey FOREIGN KEY (module_id) REFERENCES public.modules(id) ON DELETE RESTRICT;
alter table public.affectations add constraint affectations_prof_id_fkey FOREIGN KEY (prof_id) REFERENCES public.profs(id) ON DELETE RESTRICT;
alter table public.affectations add constraint affectations_semestre_id_fkey FOREIGN KEY (semestre_id) REFERENCES public.semestres(id) ON DELETE CASCADE;
alter table public.semaines add constraint semaines_niveau_id_fkey FOREIGN KEY (niveau_id) REFERENCES public.niveaux(id) ON DELETE CASCADE;
alter table public.seances add constraint seances_affectation_id_fkey FOREIGN KEY (affectation_id) REFERENCES public.affectations(id) ON DELETE CASCADE;

-- ------------------------------------------------------------------ index

CREATE INDEX affectations_semestre_id_idx ON public.affectations USING btree (semestre_id);
CREATE INDEX seances_semaine_idx ON public.seances USING btree (semaine);
CREATE INDEX semestres_niveau_id_idx ON public.semestres USING btree (niveau_id);

-- ------------------------------------------------------------------ fonctions : rôles et droits

CREATE OR REPLACE FUNCTION public.mon_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select role from public.profils where id = auth.uid()), 'EN_ATTENTE')
$function$;

CREATE OR REPLACE FUNCTION public.est_direction()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.mon_role() in ('DIRECTION','ADMIN')
$function$;

CREATE OR REPLACE FUNCTION public.est_valide()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.mon_role() in ('ASSISTANT','DIRECTION','ADMIN')
$function$;

CREATE OR REPLACE FUNCTION public.a_niveau(n uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.est_direction()
      or (public.mon_role() = 'ASSISTANT'
          and exists (select 1 from public.profil_niveaux where profil_id = auth.uid() and niveau_id = n))
$function$;

CREATE OR REPLACE FUNCTION public.niveau_affectation(a uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.niveau_id from public.affectations x join public.semestres s on s.id = x.semestre_id where x.id = a
$function$;

CREATE OR REPLACE FUNCTION public.semaine_verrouillee(n uuid, s date)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.semaines w where w.niveau_id = n and w.semaine = s and w.statut in ('SOUMISE','VERIFIEE'))
$function$;

CREATE OR REPLACE FUNCTION public.debut_semaine(d date, type_semaine text)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select d - case when type_semaine = 'SAM-DIM' then (extract(dow from d)::int + 1) % 7 else extract(isodow from d)::int - 1 end
$function$;

-- ------------------------------------------------------------------ fonctions : comptes (triggers)

-- Crée le profil à l'inscription : le tout premier compte devient ADMIN, les suivants EN_ATTENTE.
CREATE OR REPLACE FUNCTION public.creer_profil()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profils (id, email, nom, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'nom', ''),
          case when exists (select 1 from public.profils) then 'EN_ATTENTE' else 'ADMIN' end);
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.proteger_role()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then return new; end if;
  if new.role <> old.role and 'ADMIN' in (new.role, old.role) and public.mon_role() <> 'ADMIN' then
    raise exception 'Seul un administrateur peut donner ou retirer le rôle administrateur';
  end if;
  if new.role <> old.role and not public.est_direction() then
    raise exception 'Seule la direction peut changer un rôle';
  end if;
  if new.role <> old.role and old.id = auth.uid() and old.role = 'ADMIN' then
    raise exception 'Un administrateur ne peut pas retirer son propre rôle';
  end if;
  return new;
end $function$;

-- ------------------------------------------------------------------ fonctions : saisie (triggers)

CREATE OR REPLACE FUNCTION public.horodater()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin new.updated_at := now(); new.saisi_par := auth.uid(); return new; end $function$;

CREATE OR REPLACE FUNCTION public.controler_statut()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is not null and not public.est_direction() then
    if new.statut in ('VERIFIEE','A_CORRIGER') then
      raise exception 'Seule la direction peut vérifier ou renvoyer une semaine';
    end if;
    if tg_op = 'UPDATE' and old.statut = 'VERIFIEE' then
      raise exception 'Semaine déjà vérifiée : modification réservée à la direction';
    end if;
    if tg_op = 'UPDATE' then new.commentaire := old.commentaire; end if;
  end if;
  if new.statut = 'SOUMISE' and (tg_op = 'INSERT' or old.statut <> 'SOUMISE') then
    new.soumise_par := auth.uid(); new.soumise_le := now();
  end if;
  if new.statut = 'VERIFIEE' and (tg_op = 'INSERT' or old.statut <> 'VERIFIEE') then
    new.verifiee_par := auth.uid(); new.verifiee_le := now();
  end if;
  return new;
end $function$;

-- ------------------------------------------------------------------ fonctions : portail des professeurs (anon)

CREATE OR REPLACE FUNCTION public.prof_portail(p_jeton uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_prof public.profs;
  v_auj date := (now() at time zone 'Africa/Dakar')::date;
begin
  select * into v_prof from public.profs where jeton = p_jeton and actif;
  if not found then return null; end if;
  return json_build_object(
    'prof', json_build_object('civilite', v_prof.civilite, 'nom', v_prof.nom, 'prenom', v_prof.prenom),
    'aujourdhui', v_auj,
    'modules', coalesce((select json_agg(m order by m.niveau, m.module, m.groupe) from (
      select x.id as affectation_id, mo.intitule as module, x.filieres, g.nom as groupe, s.nom as semestre,
             n.id as niveau_id, n.code as niveau, n.type_semaine, x.volume, x.heures_seance, x.effectif,
             greatest(x.date_debut, s.date_debut) as debut, least(x.date_fin, s.date_fin) as fin,
             (select coalesce(sum(z.heures), 0) from public.seances z where z.affectation_id = x.id) as cumul
      from public.affectations x
      join public.semestres s on s.id = x.semestre_id
      join public.niveaux n on n.id = s.niveau_id
      join public.groupes g on g.id = x.groupe_id
      join public.modules mo on mo.id = x.module_id
      where x.prof_id = v_prof.id and s.date_debut is not null   -- semester not scheduled yet: hidden
        and coalesce(greatest(x.date_debut, s.date_debut), v_auj) <= v_auj + 7
        and coalesce(least(x.date_fin, s.date_fin), v_auj) >= v_auj - 14) m), '[]'::json),
    'seances', coalesce((select json_agg(z order by z.semaine, z.seance) from (
      select z.id, z.affectation_id, z.semaine, z.seance, z.jour, z.type, z.heures, z.contenu, z.objectif,
             z.presents, z.obs_prof, z.prof_le
      from public.seances z join public.affectations x on x.id = z.affectation_id
      where x.prof_id = v_prof.id and z.semaine >= v_auj - 14) z), '[]'::json),
    'verrous', coalesce((select json_agg(json_build_object('niveau_id', w.niveau_id, 'semaine', w.semaine))
      from public.semaines w
      where w.statut in ('SOUMISE','VERIFIEE') and w.semaine >= v_auj - 14
        and w.niveau_id in (select s.niveau_id from public.affectations x join public.semestres s on s.id = x.semestre_id
                            where x.prof_id = v_prof.id)), '[]'::json));
end $function$;

CREATE OR REPLACE FUNCTION public.prof_enregistrer(p_jeton uuid, p_affectation uuid, p_jour date, p_type text, p_heures numeric, p_contenu text, p_objectif text, p_presents integer, p_obs_prof text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_prof uuid;
  a record;
  v_auj date := (now() at time zone 'Africa/Dakar')::date;
  v_sem date;
  v_fin date;
  v_id uuid;
  v_num smallint;
  v_eff int;
begin
  select id into v_prof from public.profs where jeton = p_jeton and actif;
  if v_prof is null then
    raise exception 'Ce lien n''est plus valable. Demandez un nouveau lien à l''assistant de suivi des cours.';
  end if;
  select x.id, x.effectif, x.date_debut, x.date_fin, s.niveau_id, s.date_debut as s_debut, s.date_fin as s_fin, n.type_semaine
    into a
    from public.affectations x join public.semestres s on s.id = x.semestre_id join public.niveaux n on n.id = s.niveau_id
   where x.id = p_affectation and x.prof_id = v_prof;
  if not found then raise exception 'Ce cours ne fait pas partie de vos modules.'; end if;
  if p_jour is null or p_jour > v_auj or p_jour < v_auj - 7 then
    raise exception 'Date du cours : aujourd''hui ou l''un des 7 derniers jours.';
  end if;
  v_sem := public.debut_semaine(p_jour, a.type_semaine);
  v_fin := v_sem + case when a.type_semaine = 'SAM-DIM' then 1 else 5 end;
  -- same rule as the assistant's weekly entry: the module runs at some point of that week
  if a.s_debut > v_fin or a.s_fin < v_sem or a.date_debut > v_fin or a.date_fin < v_sem then
    raise exception 'Ce module n''est pas programmé à cette date.';
  end if;
  if p_type is null or p_type not in ('PRISE DE CONTACT','COURS','TD/TP','EVALUATION','EXAMEN','RATTRAPAGE','TERRAIN') then
    raise exception 'Type de séance inconnu.';
  end if;
  if p_heures is null or p_heures <= 0 or p_heures > 12 then raise exception 'Heures faites : entre 0,5 et 12.'; end if;
  if coalesce(trim(p_contenu), '') = '' then raise exception 'Le contenu du cours est obligatoire.'; end if;
  if p_presents is null or p_presents < 0 then raise exception 'Indiquez le nombre d''étudiants présents.'; end if;
  if length(p_contenu) > 2000 or length(coalesce(p_objectif, '')) > 1000 or length(coalesce(p_obs_prof, '')) > 500 then
    raise exception 'Texte trop long : résumez en quelques lignes.';
  end if;
  if public.semaine_verrouillee(a.niveau_id, v_sem) then
    raise exception 'Le tableau de cette semaine est déjà transmis à la direction : envoyez le contenu à l''assistant de suivi.';
  end if;

  -- same module, same week: the same class date is a correction; otherwise fill a blank line prepared by
  -- the assistant; otherwise a new session of the week (catch-up). A line the assistant already filled is never overwritten.
  select id, effectif into v_id, v_eff from public.seances
   where affectation_id = a.id and semaine = v_sem and jour = p_jour order by seance limit 1;
  if v_id is null then
    select id, effectif into v_id, v_eff from public.seances
     where affectation_id = a.id and semaine = v_sem and jour is null and prof_le is null
       and trim(contenu) = '' and type not in ('ANNULE','DEPROGRAMME')
     order by seance limit 1;
  end if;
  v_eff := coalesce(v_eff, a.effectif);
  if v_eff is not null and p_presents > v_eff then
    raise exception 'Présents (%) supérieurs à l''effectif de la classe (%).', p_presents, v_eff;
  end if;

  if v_id is not null then
    update public.seances
       set type = p_type, heures = p_heures, contenu = upper(trim(p_contenu)), objectif = upper(trim(coalesce(p_objectif, ''))),
           presents = p_presents, effectif = v_eff, obs_prof = coalesce(nullif(upper(trim(p_obs_prof)), ''), 'NEANT'),
           jour = p_jour, prof_le = now()
     where id = v_id
     returning seance into v_num;
  else
    select coalesce(max(seance), 0) + 1 into v_num from public.seances where affectation_id = a.id and semaine = v_sem;
    if v_num > 6 then raise exception 'Déjà 6 séances cette semaine pour ce module : voir l''assistant de suivi.'; end if;
    insert into public.seances (affectation_id, semaine, seance, type, heures, contenu, objectif, presents, effectif, obs_prof, jour, prof_le)
    values (a.id, v_sem, v_num, p_type, p_heures, upper(trim(p_contenu)), upper(trim(coalesce(p_objectif, ''))), p_presents, v_eff,
            coalesce(nullif(upper(trim(p_obs_prof)), ''), 'NEANT'), p_jour, now());
  end if;
  return json_build_object('semaine', v_sem, 'seance', v_num);
end $function$;

-- ------------------------------------------------------------------ droits d'exécution
-- En production, aucune fonction n'est exécutable par PUBLIC. Seules prof_portail et
-- prof_enregistrer sont ouvertes à anon (lien personnel des professeurs).

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.mon_role() to authenticated, service_role;
grant execute on function public.est_direction() to authenticated, service_role;
grant execute on function public.est_valide() to authenticated, service_role;
grant execute on function public.a_niveau(uuid) to authenticated, service_role;
grant execute on function public.niveau_affectation(uuid) to authenticated, service_role;
grant execute on function public.semaine_verrouillee(uuid, date) to authenticated, service_role;
grant execute on function public.debut_semaine(date, text) to authenticated, service_role;
grant execute on function public.prof_portail(uuid) to anon, authenticated, service_role;
grant execute on function public.prof_enregistrer(uuid, uuid, date, text, numeric, text, text, integer, text) to anon, authenticated, service_role;
-- creer_profil, proteger_role, horodater, controler_statut : triggers uniquement (postgres).

-- ------------------------------------------------------------------ triggers

CREATE TRIGGER creer_profil AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.creer_profil();
CREATE TRIGGER proteger_role BEFORE UPDATE ON public.profils FOR EACH ROW EXECUTE FUNCTION public.proteger_role();
CREATE TRIGGER horodater BEFORE UPDATE ON public.seances FOR EACH ROW EXECUTE FUNCTION public.horodater();
CREATE TRIGGER controler_statut BEFORE INSERT OR UPDATE ON public.semaines FOR EACH ROW EXECUTE FUNCTION public.controler_statut();

-- ------------------------------------------------------------------ RLS

alter table public.affectations enable row level security;
alter table public.groupes enable row level security;
alter table public.modules enable row level security;
alter table public.niveaux enable row level security;
alter table public.profil_niveaux enable row level security;
alter table public.profils enable row level security;
alter table public.profs enable row level security;
alter table public.seances enable row level security;
alter table public.semaines enable row level security;
alter table public.semestres enable row level security;

-- profils
create policy profils_lire on public.profils as permissive for select to authenticated
  using (((id = auth.uid()) OR est_direction()));
create policy profils_modifier on public.profils as permissive for update to authenticated
  using (((id = auth.uid()) OR est_direction()))
  with check (((id = auth.uid()) OR est_direction()));
create policy profils_supprimer on public.profils as permissive for delete to authenticated
  using ((est_direction() AND (id <> auth.uid())));

-- profil_niveaux
create policy pn_lire on public.profil_niveaux as permissive for select to authenticated
  using (((profil_id = auth.uid()) OR est_direction()));
create policy pn_ecrire on public.profil_niveaux as permissive for all to authenticated
  using (est_direction())
  with check (est_direction());

-- niveaux
create policy niveaux_lire on public.niveaux as permissive for select to authenticated
  using (a_niveau(id));
create policy niveaux_ecrire on public.niveaux as permissive for all to authenticated
  using (est_direction())
  with check (est_direction());

-- semestres
create policy semestres_lire on public.semestres as permissive for select to authenticated
  using (a_niveau(niveau_id));
create policy semestres_ecrire on public.semestres as permissive for all to authenticated
  using (a_niveau(niveau_id))
  with check (a_niveau(niveau_id));

-- groupes
create policy groupes_lire on public.groupes as permissive for select to authenticated
  using (a_niveau(niveau_id));
create policy groupes_ecrire on public.groupes as permissive for all to authenticated
  using (a_niveau(niveau_id))
  with check (a_niveau(niveau_id));

-- modules
create policy modules_lire on public.modules as permissive for select to authenticated
  using (est_valide());
create policy modules_ajouter on public.modules as permissive for insert to authenticated
  with check (est_valide());
create policy modules_modifier on public.modules as permissive for update to authenticated
  using (est_valide())
  with check (est_valide());
create policy modules_supprimer on public.modules as permissive for delete to authenticated
  using (est_direction());

-- profs
create policy profs_lire on public.profs as permissive for select to authenticated
  using (est_valide());
create policy profs_ajouter on public.profs as permissive for insert to authenticated
  with check (est_valide());
create policy profs_modifier on public.profs as permissive for update to authenticated
  using (est_valide())
  with check (est_valide());
create policy profs_supprimer on public.profs as permissive for delete to authenticated
  using (est_direction());

-- affectations
create policy affectations_lire on public.affectations as permissive for select to authenticated
  using (a_niveau(( SELECT s.niveau_id FROM semestres s WHERE (s.id = affectations.semestre_id))));
create policy affectations_ecrire on public.affectations as permissive for all to authenticated
  using (a_niveau(( SELECT s.niveau_id FROM semestres s WHERE (s.id = affectations.semestre_id))))
  with check ((a_niveau(( SELECT s.niveau_id FROM semestres s WHERE (s.id = affectations.semestre_id)))
           AND (( SELECT s.niveau_id FROM semestres s WHERE (s.id = affectations.semestre_id))
              = ( SELECT g.niveau_id FROM groupes g WHERE (g.id = affectations.groupe_id)))));

-- semaines
create policy semaines_lire on public.semaines as permissive for select to authenticated
  using (a_niveau(niveau_id));
create policy semaines_ajouter on public.semaines as permissive for insert to authenticated
  with check (a_niveau(niveau_id));
create policy semaines_modifier on public.semaines as permissive for update to authenticated
  using (a_niveau(niveau_id))
  with check (a_niveau(niveau_id));
create policy semaines_supprimer on public.semaines as permissive for delete to authenticated
  using (est_direction());

-- seances
create policy seances_lire on public.seances as permissive for select to authenticated
  using (a_niveau(niveau_affectation(affectation_id)));
create policy seances_ecrire on public.seances as permissive for all to authenticated
  using ((a_niveau(niveau_affectation(affectation_id)) AND (est_direction() OR (NOT semaine_verrouillee(niveau_affectation(affectation_id), semaine)))))
  with check ((a_niveau(niveau_affectation(affectation_id)) AND (est_direction() OR (NOT semaine_verrouillee(niveau_affectation(affectation_id), semaine)))));
