-- A recipe's image must be a file directly inside its owner's storage folder.
-- Without this, an owner could point image_path at another user's file, and code running
-- with the service role (the `share` function) would sign or copy it for them.
alter table public.recipes
  add constraint recipes_image_path_owner check (
    image_path is null
    or (
      image_path ~ ('^' || user_id::text || '/[A-Za-z0-9._-]+$')
      and image_path not like '%..%'
    )
  );
