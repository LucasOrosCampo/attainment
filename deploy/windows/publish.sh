#!/usr/bin/env bash
set -euo pipefail

tag="$GITHUB_REF_NAME"
repo="$GITHUB_REPOSITORY"
installer="$ATTAINMENT_INSTALLER"
checksum="${installer%.exe}.sha256"

if ! gh release view "$tag" --repo "$repo" >/dev/null; then
  preview=()
  if [[ "$tag" == *-preview.* ]]; then
    preview+=(--prerelease --latest=false)
  fi
  gh release create "$tag" --repo "$repo" --draft --verify-tag \
    --title "Attainment $tag para Windows" --generate-notes "${preview[@]}" \
    --notes "Instalador para Windows 11 x64 verificado en GitHub Actions. Incluye Node, PDF y OCR. [Guía de instalación y prueba](https://github.com/$repo/blob/$tag/deploy/windows/PRUEBA.md). Compilación sin firma Authenticode."
fi

release="$(gh release view "$tag" --repo "$repo" --json assets,isDraft)"
for asset in "$installer" "$checksum"; do
  # GitHub can leave a starter asset after an interrupted upload.
  if jq -e --arg asset "$asset" 'any(.assets[]; .name == $asset and .state == "starter")' <<< "$release" >/dev/null; then
    gh release delete-asset "$tag" "$asset" --repo "$repo" --yes
  fi
done
asset_names="$(jq -r '.assets[] | select(.state == "uploaded") | .name' <<< "$release")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# A rebuilt installer may differ. Use the already uploaded installer to verify
# or reconstruct its checksum when resuming an interrupted publication.
binary="$installer"
if grep -Fxq -- "$installer" <<< "$asset_names"; then
  gh release download "$tag" --repo "$repo" --pattern "$installer" --dir "$tmp"
  binary="$tmp/$installer"
fi
sha256sum "$binary" | awk -v file="$installer" '{print $1 "  " file}' > "$checksum"

if grep -Fxq -- "$checksum" <<< "$asset_names"; then
  gh release download "$tag" --repo "$repo" --pattern "$checksum" --dir "$tmp"
  if ! cmp -s "$checksum" "$tmp/$checksum"; then
    echo "The existing checksum does not match the installer for $tag." >&2
    exit 1
  fi
fi

if [[ "$binary" == "$installer" ]]; then
  gh release upload "$tag" --repo "$repo" "$installer"
fi
if [[ ! -f "$tmp/$checksum" ]]; then
  gh release upload "$tag" --repo "$repo" "$checksum"
fi
if [[ "$(jq -r '.isDraft' <<< "$release")" == true ]]; then
  gh release edit "$tag" --repo "$repo" --draft=false
fi
