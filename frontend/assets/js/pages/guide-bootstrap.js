try {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2');
  if (!context) throw new Error('WebGL 2 không khả dụng');
  context.getExtension('WEBGL_lose_context')?.loseContext();
  await import('./kit3d.js');
} catch {
  const message = document.getElementById('loading');
  const id = new URLSearchParams(location.search).get('id');
  const link = document.createElement('a');
  link.href = id ? `../community/index.html?project=${encodeURIComponent(id)}` : '../community/index.html';
  link.textContent = 'Mở hướng dẫn trong Cộng đồng';
  message.replaceChildren('Không mở được mô hình 3D trên thiết bị này. ', link);
}
