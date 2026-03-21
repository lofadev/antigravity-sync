// @ts-check
(function () {
  // @ts-ignore
  const vscode = acquireVsCodeApi();

  let selectedGistId = null;
  let currentGistId = null;

  const gistListEl = document.getElementById('gist-list');
  const previewPlaceholder = document.getElementById('preview-placeholder');
  const previewContent = document.getElementById('preview-content');
  const previewLoading = document.getElementById('preview-loading');
  const previewTitle = document.getElementById('preview-title');
  const previewMeta = document.getElementById('preview-meta');
  const previewFiles = document.getElementById('preview-files');
  const createGistBtn = document.getElementById('create-gist-btn');
  const useGistBtn = document.getElementById('use-gist-btn');
  const cancelBtn = document.getElementById('cancel-btn');

  vscode.postMessage({ type: 'fetchGists' });

  createGistBtn.addEventListener('click', function () {
    vscode.postMessage({ type: 'createGist' });
  });

  useGistBtn.addEventListener('click', function () {
    if (selectedGistId) {
      vscode.postMessage({ type: 'selectGist', gistId: selectedGistId });
    }
  });

  cancelBtn.addEventListener('click', function () {
    vscode.postMessage({ type: 'cancel' });
  });

  window.addEventListener('message', function (event) {
    var message = event.data;
    switch (message.type) {
      case 'gistList':
        currentGistId = message.currentGistId || null;
        renderGistList(message.gists);
        break;
      case 'gistContent':
        renderPreview(message.content);
        break;
      case 'gistCreated':
        selectedGistId = message.gistId;
        vscode.postMessage({ type: 'fetchGists' });
        break;
      case 'error':
        handleError(message);
        break;
    }
  });

  function renderGistList(gists) {
    if (!gists || gists.length === 0) {
      gistListEl.innerHTML = '';
      var emptyDiv = document.createElement('div');
      emptyDiv.className = 'empty-state';
      var emptyP = document.createElement('p');
      emptyP.textContent = 'No Gists found';
      emptyDiv.appendChild(emptyP);
      var createBtn = document.createElement('button');
      createBtn.className = 'btn primary';
      createBtn.textContent = 'Create New Gist';
      createBtn.addEventListener('click', function () {
        vscode.postMessage({ type: 'createGist' });
      });
      emptyDiv.appendChild(createBtn);
      gistListEl.appendChild(emptyDiv);
      return;
    }

    gistListEl.innerHTML = '';
    for (var i = 0; i < gists.length; i++) {
      var gist = gists[i];
      var item = document.createElement('div');
      item.className = 'gist-item' + (gist.isAntigravity ? ' antigravity' : '');
      if (gist.id === selectedGistId) {
        item.classList.add('selected');
      }

      var desc = gist.description || 'Untitled Gist';
      var star = gist.isAntigravity ? '\u2605 ' : '';

      var descDiv = document.createElement('div');
      descDiv.className = 'gist-desc';
      descDiv.appendChild(document.createTextNode(star + desc));

      if (gist.id === currentGistId) {
        var badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = '\u2713 Currently used';
        descDiv.appendChild(badge);
      }

      var metaDiv = document.createElement('div');
      metaDiv.className = 'gist-meta';
      metaDiv.textContent = gist.id.substring(0, 8) + ' \u00B7 ' + gist.fileCount + ' file' + (gist.fileCount !== 1 ? 's' : '');

      item.appendChild(descDiv);
      item.appendChild(metaDiv);

      (function (gistId) {
        item.addEventListener('click', function () {
          selectedGistId = gistId;
          var allItems = document.querySelectorAll('.gist-item');
          for (var j = 0; j < allItems.length; j++) {
            allItems[j].classList.remove('selected');
          }
          this.classList.add('selected');
          showPreviewLoading();
          vscode.postMessage({ type: 'fetchGistContent', gistId: gistId });
        });
      })(gist.id);

      gistListEl.appendChild(item);
    }
  }

  function renderPreview(content) {
    previewPlaceholder.style.display = 'none';
    previewLoading.style.display = 'none';
    previewContent.style.display = 'block';

    previewTitle.textContent = content.description || 'Untitled Gist';
    previewMeta.textContent = 'Created: ' + new Date(content.createdAt).toLocaleDateString() + ' \u00B7 ' + Object.keys(content.files).length + ' files';

    previewFiles.innerHTML = '';
    var syncFiles = ['settings.json', 'keybindings.json', 'extensions.json', '_sync_metadata.json'];

    var filenames = Object.keys(content.files);
    for (var i = 0; i < filenames.length; i++) {
      var filename = filenames[i];
      var file = content.files[filename];
      var section = document.createElement('div');
      section.className = 'file-section';

      var h3 = document.createElement('h3');

      if (syncFiles.indexOf(filename) !== -1) {
        h3.textContent = filename;
        var pre = document.createElement('pre');
        var code = document.createElement('code');
        code.textContent = file.content;
        pre.appendChild(code);
        section.appendChild(h3);
        section.appendChild(pre);
      } else {
        h3.textContent = filename + ' (non-sync file)';
        section.appendChild(h3);
      }

      previewFiles.appendChild(section);
    }
  }

  function showPreviewLoading() {
    previewPlaceholder.style.display = 'none';
    previewContent.style.display = 'none';
    previewLoading.style.display = 'flex';
  }

  function handleError(message) {
    if (message.source === 'fetchGists') {
      gistListEl.innerHTML = '';
      var errorDiv = document.createElement('div');
      errorDiv.className = 'error-state';
      var errorP = document.createElement('p');
      errorP.textContent = 'Failed to load gists: ' + message.message;
      var retryBtn = document.createElement('button');
      retryBtn.className = 'btn btn-secondary';
      retryBtn.textContent = 'Retry';
      retryBtn.addEventListener('click', function () {
        gistListEl.innerHTML = '';
        var loadingDiv = document.createElement('div');
        loadingDiv.className = 'loading';
        loadingDiv.textContent = 'Loading gists...';
        gistListEl.appendChild(loadingDiv);
        vscode.postMessage({ type: 'fetchGists' });
      });
      errorDiv.appendChild(errorP);
      errorDiv.appendChild(retryBtn);
      gistListEl.appendChild(errorDiv);
    } else if (message.source === 'fetchGistContent') {
      previewPlaceholder.style.display = 'none';
      previewLoading.style.display = 'none';
      previewContent.style.display = 'block';
      previewFiles.innerHTML = '';
      var contentError = document.createElement('div');
      contentError.className = 'error-state';
      var contentP = document.createElement('p');
      contentP.textContent = 'Could not load content: ' + message.message;
      contentError.appendChild(contentP);
      var contentRetryBtn = document.createElement('button');
      contentRetryBtn.className = 'btn';
      contentRetryBtn.textContent = 'Retry';
      contentRetryBtn.addEventListener('click', function () {
        if (selectedGistId) {
          previewFiles.innerHTML = '';
          previewLoading.style.display = 'block';
          previewContent.style.display = 'none';
          vscode.postMessage({ type: 'fetchGistContent', gistId: selectedGistId });
        }
      });
      contentError.appendChild(contentRetryBtn);
      previewFiles.appendChild(contentError);
    } else if (message.source === 'createGist') {
      var createError = document.createElement('div');
      createError.className = 'error-state';
      var createP = document.createElement('p');
      createP.textContent = 'Failed to create gist: ' + message.message;
      createError.appendChild(createP);
      var createRetryBtn = document.createElement('button');
      createRetryBtn.className = 'btn';
      createRetryBtn.textContent = 'Retry';
      createRetryBtn.addEventListener('click', function () {
        vscode.postMessage({ type: 'createGist' });
      });
      createError.appendChild(createRetryBtn);
      gistListEl.appendChild(createError);
    } else if (message.source === 'selectGist') {
      var selectError = document.createElement('div');
      selectError.className = 'error-state';
      var selectP = document.createElement('p');
      selectP.textContent = message.message;
      selectError.appendChild(selectP);
      previewFiles.appendChild(selectError);
    }
  }
})();
