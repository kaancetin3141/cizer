#!/usr/bin/env bash
# web derlemesini Next.js public dizinine senkronlar (önizleme için)
set -e
cd "$(dirname "$0")/../packages/web"
npm run build
rm -rf /home/z/my-project/public/cizer
mkdir -p /home/z/my-project/public/cizer
cp -r dist/* /home/z/my-project/public/cizer/
echo "OK: /cizer/index.html guncellendi"
