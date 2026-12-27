# Exercise video manager

Open /dashboard/admin#Videos as a Super Admin, Content Manager or Fitness Expert. Business membership alone grants no editorial privileges.

## Content workflow

1. Search by exercise name, ID, title or creator. Select the exercise and choose Add video. Use an authorized YouTube ID for public embeds, or upload an authorized H.264 MP4 or VP8/VP9 WebM of up to 80 MB.
2. Record the creator and permission or license. For uploaded and catalog files choose a preview frame in seconds. Enter optional captions one per line using start seconds | end seconds | text. Caption controls also allow seeking to each timestamp.
3. Save as draft, then use Edit / replace and Preview saved asset to inspect it. Verify movement, side, equipment, range, posture and hold duration before setting Exact. This status records an editorial decision. It is never inferred from successful playback.
4. Set the plan, publication state and optional default. Every exercise needs a published Basic option. Public embeds and existing public files can only be Basic. Uploaded Premium clips require Professional videos in Plans. Business clips additionally require Business membership. Admin previews explicitly simulate each plan.
5. A source replacement in the editor archives the old clip. Version history restores an entire earlier video list as a new revision. Use Bulk import & update to export a filtered page of editable JSON, then apply up to 100 complete exercise lists atomically. Older revisions cannot overwrite later edits.
6. Check playback alerts. Local files are checked on library load. Embedded playback errors and member reports contribute to the alert count. Confirm the fix before resolving an alert. Counts are best-effort player events per mounted video and do not identify unique viewers. Embeds can block telemetry. No periodic third-party availability crawler runs.

## Operations

Run Alembic through 011_videos and install backend requirements including PyAV. Store and back up backend/.media with PostgreSQL. Files use random IDs and never use client paths. Every media, poster or range request checks current access. Unpublished uploads and historical versions occupy disk. A successful upload followed by an abandoned edit may leave unreferenced files. Review references in all video_editions before removal. Local file storage is for this installation. No cloud service, paid video catalog, client-specific workspace or deployment is configured here.

Existing exercise fields provide the seed video. Once versioned, use Videos for changes. Public marketing loops remain separate. The two outstanding review IDs are 683 and 866.
