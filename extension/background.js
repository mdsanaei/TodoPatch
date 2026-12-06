// TodoPatch background worker: only the once-a-day check for a newer release (see update/update-bg.js).
self.PatchUpdateConfig = { repo: 'mdsanaei/TodoPatch', page: 'https://mdsanaei.github.io/TodoPatch/' };
importScripts('update/update-core.js', 'update/update-bg.js');
