# Brings the preview branch up to date with main before promoting (or whenever main gets code changes).
# Merges origin/main into preview, keeps the preview's own copies of the generated data and built site where both sides
# changed them (the next "Refresh preview" run rescores the data), rebuilds the site, commits and pushes preview.
# Stops and leaves the merge open if a source file conflicts, since that needs a person.
#   powershell -ExecutionPolicy Bypass -File ".\build\preview-sync.ps1"           (merge, rebuild, commit, push)
#   powershell -ExecutionPolicy Bypass -File ".\build\preview-sync.ps1" -NoPush   (everything but the push)
param([switch]$NoPush)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
function Invoke-Git { & git @args; if ($LASTEXITCODE) { throw "git $($args -join ' ') failed" } }

if (git status --porcelain --untracked-files=no) { throw 'There are uncommitted changes. Commit or stash them first.' }
Invoke-Git fetch -q origin
Invoke-Git switch -q preview
git show-ref --verify --quiet refs/remotes/origin/preview
if ($LASTEXITCODE -eq 0) {
  git merge -q --ff-only origin/preview
  if ($LASTEXITCODE) { throw 'Local preview and GitHub''s preview have both changed. Merge origin/preview into preview first.' }
}

git merge --no-ff --no-edit -m 'Merge main into preview' origin/main | Out-Null
$conflicts = @(git diff --name-only --diff-filter=U)
$generated = '^(build/data/|build/seasons/|build/feed/|build/pipeline/last-[a-z]+\.json$|index\.html$|css/|js/|data/|seasons/|pipeline/)'
$source = @($conflicts | Where-Object { $_ -notmatch $generated })
if ($source.Count) {
  "These source files conflict and need a person (the merge is left open; 'git merge --abort' undoes it):"
  $source | ForEach-Object { "  $_" }
  exit 1
}
# -f: the built site folders are in .gitignore even though their files are tracked
foreach ($f in $conflicts) { Invoke-Git checkout -q --ours -- $f; Invoke-Git add -f -- $f }
if ($conflicts.Count) { "Kept the preview's copy of $($conflicts.Count) generated file(s)." }

& "$PSScriptRoot\build.ps1"
git add -u -- index.html css js data seasons pipeline
if (Test-Path .git\MERGE_HEAD) { Invoke-Git commit -q --no-edit }
elseif (git diff --cached --name-only) { Invoke-Git commit -q -m 'Rebuild preview site' }
git log --oneline -1
if ($NoPush) { 'Not pushed (-NoPush).' } else { Invoke-Git push -q origin preview; 'Pushed preview. It shows at /preview/ after the next publish (within 30 minutes).' }
