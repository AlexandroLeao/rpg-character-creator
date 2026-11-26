-- Aggregate, CTE, join and window-function examples on synthetic data only.
with class_counts as (
 select character_class, count(*) as characters from public.characters group by character_class
), ranked as (
 select character_class, characters,
        dense_rank() over(order by characters desc) as class_rank,
        round(100.0 * characters / sum(characters) over(), 2) as share_percent
 from class_counts
)
select json_build_object(
 'classes', (select json_agg(ranked order by character_class) from ranked),
 'accounts', (select count(*) from auth.users),
 'characters', (select count(*) from public.characters),
 'accounts_without_character', (select count(*) from auth.users u left join public.characters c on c.user_id=u.id where c.id is null),
 'latest_per_class', (select count(*) from (select row_number() over(partition by character_class order by created_at desc,id) as rn from public.characters) s where rn=1)
);
