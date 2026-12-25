const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

// 把选择、粘贴或拖入的图片文件转为附件，忽略非图片
export async function readImageAttachments(files) {
  const images = Array.from(files || []).filter((f) => f.type.startsWith('image/'));
  return Promise.all(
    images.map(async (file) => ({
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name || '图片',
      url: await readAsDataUrl(file)
    }))
  );
}
