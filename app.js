const cameraStatus = document.getElementById('camera-status');
const previewStatus = document.getElementById('preview-status');
const previewVideo = document.getElementById('preview-video');
const photoCanvas = document.getElementById('photo-canvas');
const frameOverlay = document.getElementById('frame-overlay');
const connectBtn = document.getElementById('connect-btn');
const previewBtn = document.getElementById('preview-btn');
const captureBtn = document.getElementById('capture-btn');
const downloadBtn = document.getElementById('download-btn');
const frameOptions = document.querySelectorAll('.frame-option');
const photoModal = document.getElementById('photo-preview-modal');
const capturedPhoto = document.getElementById('captured-photo');
const savePhotoBtn = document.getElementById('save-photo-btn');
const retakeBtn = document.getElementById('retake-btn');
const closeModal = document.querySelector('.close');
const toast = document.getElementById('toast');
const cameraOptionsContainer = document.getElementById('camera-options');
const refreshCamerasBtn = document.getElementById('refresh-cameras');
const selectedCameraSpan = document.getElementById('selected-camera');

let currentFrame = 'none';
let isPreviewing = false;
let capturedImageData = null;
let mediaStream = null;
let photoContext = photoCanvas.getContext('2d');
let availableCameras = [];
let selectedCameraId = null;
let isEnumerating = false;
let gpCamera = null;
let liveViewInterval = null;
let Camera = null;

const KNOWN_INCOMPATIBLE_CAMERAS = [
    'gopro',
    'hero',
    'drone',
    'mass storage',
    'usb mass'
];

function isBrowserSupported() {
    const userAgent = navigator.userAgent.toLowerCase();
    
    if (userAgent.includes('safari') && !userAgent.includes('chrome')) {
        return { 
            supported: false, 
            browser: 'Safari',
            reason: 'Safari 不支持 WebUSB 和 SharedArrayBuffer' 
        };
    }
    
    if (!navigator.usb) {
        return { 
            supported: false, 
            browser: '当前浏览器',
            reason: '不支持 WebUSB API' 
        };
    }
    
    try {
        if (!window.SharedArrayBuffer) {
            return { 
                supported: false, 
                browser: '当前浏览器',
                reason: '不支持 SharedArrayBuffer' 
            };
        }
    } catch (e) {
        return { 
            supported: false, 
            browser: '当前浏览器',
            reason: 'SharedArrayBuffer 不可用（需要跨域隔离）' 
        };
    }
    
    return { supported: true, browser: 'Chrome', reason: '' };
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
}

function updateCameraStatus(isConnected) {
    cameraStatus.textContent = isConnected ? '已连接' : '未连接';
    cameraStatus.className = `status ${isConnected ? 'online' : 'offline'}`;
    connectBtn.textContent = isConnected ? '断开连接' : '连接相机';
    previewBtn.disabled = !isConnected;
}

function updatePreviewStatus(isActive) {
    previewStatus.textContent = isActive ? '预览: 运行中' : '预览: 已停止';
    previewStatus.className = `status ${isActive ? 'active' : ''}`;
    previewBtn.innerHTML = isActive 
        ? '<span class="btn-icon">⏹️</span>停止预览' 
        : '<span class="btn-icon">▶️</span>开始预览';
    previewBtn.classList.toggle('active', isActive);
    captureBtn.disabled = !isActive;
}

function setFrame(frameType) {
    currentFrame = frameType;
    frameOverlay.className = `frame-overlay ${frameType !== 'none' ? `frame-${frameType}` : ''}`;
    
    frameOptions.forEach(option => {
        option.classList.toggle('active', option.dataset.frame === frameType);
    });
}

function isCameraCompatible(cameraLabel) {
    if (!cameraLabel) return true;
    
    const lowerLabel = cameraLabel.toLowerCase();
    
    for (const incompatible of KNOWN_INCOMPATIBLE_CAMERAS) {
        if (lowerLabel.includes(incompatible)) {
            return false;
        }
    }
    
    return true;
}

async function initWebGphoto2() {
    if (Camera) return;
    
    try {
        const module = await import('./web-gphoto2-wrapper.js');
        Camera = module.Camera;
        console.log('web-gphoto2 loaded successfully');
    } catch (error) {
        console.error('Failed to load web-gphoto2:', error);
        showToast('web-gphoto2 加载失败，仅支持普通摄像头');
    }
}

async function getAvailableCameras() {
    if (isEnumerating) {
        showToast('正在检测中，请稍候...');
        return;
    }
    
    isEnumerating = true;
    refreshCamerasBtn.disabled = true;
    refreshCamerasBtn.style.opacity = '0.5';
    
    try {
        await initWebGphoto2();
        
        const devices = await navigator.mediaDevices.enumerateDevices();
        availableCameras = devices.filter(device => device.kind === 'videoinput');
        
        renderCameraOptions();
        return availableCameras;
    } catch (error) {
        console.error('Failed to enumerate devices:', error);
        showToast('无法获取摄像头列表');
        return [];
    } finally {
        isEnumerating = false;
        refreshCamerasBtn.disabled = false;
        refreshCamerasBtn.style.opacity = '1';
    }
}

function renderCameraOptions() {
    const refreshBtn = cameraOptionsContainer.querySelector('#refresh-cameras');
    cameraOptionsContainer.innerHTML = '';
    cameraOptionsContainer.appendChild(refreshBtn);
    
    if (availableCameras.length === 0) {
        const noCameraBtn = document.createElement('button');
        noCameraBtn.className = 'camera-option disabled';
        noCameraBtn.textContent = '📷 未检测到摄像头';
        noCameraBtn.disabled = true;
        cameraOptionsContainer.appendChild(noCameraBtn);
        selectedCameraSpan.textContent = '未检测到摄像头';
        return;
    }
    
    availableCameras.forEach((camera, index) => {
        const btn = document.createElement('button');
        const isCompatible = isCameraCompatible(camera.label);
        const cameraName = camera.label || `摄像头 ${index + 1}`;
        
        btn.className = `camera-option ${selectedCameraId === camera.deviceId ? 'active' : ''} ${!isCompatible ? 'incompatible' : ''}`;
        btn.dataset.deviceId = camera.deviceId;
        btn.title = isCompatible ? `点击选择 ${cameraName}` : `${cameraName} - 不兼容Web摄像头协议`;
        
        btn.innerHTML = `
            <span>${isCompatible ? '📷' : '⚠️'}</span> 
            ${cameraName}
            ${!isCompatible ? '<span class="warning-badge">不兼容</span>' : ''}
        `;
        
        btn.addEventListener('click', () => {
            if (isCompatible) {
                selectCamera(camera.deviceId, cameraName);
            } else {
                showToast(`⚠️ ${cameraName} 不兼容Web摄像头协议，请选择其他摄像头`);
            }
        });
        
        cameraOptionsContainer.appendChild(btn);
    });
    
    if (!selectedCameraId && availableCameras.length > 0) {
        const compatibleCamera = availableCameras.find(cam => isCameraCompatible(cam.label));
        const cameraToSelect = compatibleCamera || availableCameras[0];
        selectCamera(cameraToSelect.deviceId, cameraToSelect.label || '摄像头 1');
    }
}

function selectCamera(deviceId, cameraName) {
    selectedCameraId = deviceId;
    
    document.querySelectorAll('.camera-option').forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.deviceId === deviceId) {
            btn.classList.add('active');
        }
    });
    
    selectedCameraSpan.textContent = `已选择: ${cameraName || '摄像头'}`;
    
    if (!isCameraCompatible(cameraName)) {
        showToast(`⚠️ ${cameraName} 可能不兼容Web摄像头协议`);
    } else {
        showToast(`已选择: ${cameraName || '摄像头'}`);
    }
    
    if (isPreviewing) {
        restartPreview();
    }
}

async function restartPreview() {
    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
    }
    stopGphoto2LiveView();
    await startPreview();
}

async function connectCamera() {
    try {
        showToast('正在连接相机...');
        
        if (!selectedCameraId && availableCameras.length === 0) {
            await getAvailableCameras();
        }
        
        if (!selectedCameraId && availableCameras.length > 0) {
            const compatibleCamera = availableCameras.find(cam => isCameraCompatible(cam.label));
            const cameraToSelect = compatibleCamera || availableCameras[0];
            selectCamera(cameraToSelect.deviceId, cameraToSelect.label);
        }
        
        await connectGphoto2Camera();
    } catch (error) {
        console.error('Failed to connect camera:', error);
        showToast('连接相机失败，请检查设备连接');
    }
}

async function connectGphoto2Camera() {
    if (!Camera) {
        await initWebGphoto2();
    }
    
    if (!Camera) {
        showToast('web-gphoto2 不可用，使用普通摄像头');
        await setupWebcam();
        return;
    }
    
    try {
        showToast('正在初始化 gPhoto2 相机...');
        
        await Camera.showPicker();
        
        gpCamera = new Camera();
        await gpCamera.connect();
        
        showToast('gPhoto2 相机连接成功！');
        updateCameraStatus(true);
        
        const config = await gpCamera.getConfig();
        console.log('Camera config:', config);
        
    } catch (error) {
        console.error('gPhoto2 connection failed:', error);
        showToast('gPhoto2 连接失败，尝试使用普通摄像头');
        await setupWebcam();
    }
}

async function setupWebcam() {
    try {
        const constraints = {
            video: {
                deviceId: selectedCameraId ? { exact: selectedCameraId } : undefined,
                width: { ideal: 1280, max: 1920 },
                height: { ideal: 720, max: 1080 },
                facingMode: 'environment',
                resizeMode: 'crop-and-scale'
            },
            audio: false
        };
        
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        mediaStream = stream;
        previewVideo.srcObject = mediaStream;
        
        const track = mediaStream.getVideoTracks()[0];
        
        track.onended = () => {
            if (isPreviewing) {
                showToast('摄像头连接断开');
                stopPreview();
            }
        };
        
        previewVideo.onloadedmetadata = () => {
            console.log('Video metadata loaded');
        };
        
        previewVideo.onerror = (e) => {
            showToast('视频加载失败，请尝试重新连接');
        };
        
        showToast(`已连接: 摄像头`);
        updateCameraStatus(true);
        
    } catch (error) {
        console.error('Failed to access webcam:', error);
        
        if (error.name === 'NotAllowedError') {
            showToast('请在浏览器设置中允许摄像头权限');
        } else if (error.name === 'NotFoundError') {
            showToast('未找到指定的摄像头设备');
        } else if (error.name === 'NotReadableError') {
            showToast('摄像头被其他应用占用，请关闭其他应用后重试');
        } else {
            showToast(`无法访问摄像头: ${error.message}`);
        }
    }
}

async function startGphoto2LiveView() {
    if (!gpCamera) return;
    
    const updateLiveView = async () => {
        try {
            const blob = await gpCamera.capturePreviewAsBlob();
            const url = URL.createObjectURL(blob);
            
            if (previewVideo.src !== url) {
                previewVideo.src = url;
            }
            
        } catch (error) {
            console.error('Live view error:', error);
        }
    };
    
    liveViewInterval = setInterval(updateLiveView, 100);
}

function stopGphoto2LiveView() {
    if (liveViewInterval) {
        clearInterval(liveViewInterval);
        liveViewInterval = null;
    }
}

async function startPreview() {
    if (gpCamera) {
        previewVideo.style.display = 'block';
        photoCanvas.style.display = 'none';
        isPreviewing = true;
        updatePreviewStatus(true);
        showToast('预览已开始 (gPhoto2)');
        await startGphoto2LiveView();
    } else {
        if (!mediaStream) {
            await setupWebcam();
        }
        
        previewVideo.style.display = 'block';
        photoCanvas.style.display = 'none';
        isPreviewing = true;
        updatePreviewStatus(true);
        showToast('预览已开始');
    }
}

function stopPreview() {
    stopGphoto2LiveView();
    previewVideo.style.display = 'none';
    isPreviewing = false;
    updatePreviewStatus(false);
    showToast('预览已停止');
}

function drawFrameOnCanvas(canvas, frameType) {
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    
    switch(frameType) {
        case 'classic':
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.lineWidth = 40;
            ctx.strokeRect(20, 20, width - 40, height - 40);
            ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
            ctx.shadowBlur = 20;
            break;
            
        case 'polaroid':
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(canvas, 30, 30, width - 60, height - 80);
            ctx.fillStyle = '#333';
            ctx.font = '24px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('Photo Booth', width / 2, height - 30);
            break;
            
        case 'modern':
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.lineWidth = 20;
            ctx.strokeRect(10, 10, width - 20, height - 20);
            const gradient = ctx.createLinearGradient(0, 0, width, height);
            gradient.addColorStop(0, 'rgba(0, 0, 0, 0.1)');
            gradient.addColorStop(1, 'transparent');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, width, height);
            break;
            
        case 'vintage':
            ctx.strokeStyle = '#c9a86c';
            ctx.lineWidth = 50;
            ctx.strokeRect(25, 25, width - 50, height - 50);
            ctx.fillStyle = 'rgba(139, 69, 19, 0.1)';
            ctx.fillRect(0, 0, width, height);
            break;
    }
}

async function capturePhoto() {
    if (!isPreviewing) return;
    
    showToast('正在拍照...');
    
    if (gpCamera) {
        try {
            const file = await gpCamera.captureImageAsFile();
            const blob = file;
            capturedImageData = await blobToDataURL(blob);
            
            const img = new Image();
            img.onload = () => {
                photoCanvas.width = img.width;
                photoCanvas.height = img.height;
                photoContext.drawImage(img, 0, 0);
                
                if (currentFrame !== 'none') {
                    drawFrameOnCanvas(photoCanvas, currentFrame);
                }
                
                capturedImageData = photoCanvas.toDataURL('image/jpeg', 0.9);
                capturedPhoto.src = capturedImageData;
                photoModal.classList.add('show');
                downloadBtn.disabled = false;
                showToast('拍照完成！');
            };
            img.src = capturedImageData;
            
        } catch (error) {
            console.error('Capture failed:', error);
            showToast('拍照失败，请重试');
        }
    } else {
        const video = previewVideo;
        photoCanvas.width = video.videoWidth;
        photoCanvas.height = video.videoHeight;
        
        photoContext.drawImage(video, 0, 0);
        
        if (currentFrame !== 'none') {
            drawFrameOnCanvas(photoCanvas, currentFrame);
        }
        
        capturedImageData = photoCanvas.toDataURL('image/jpeg', 0.9);
        
        capturedPhoto.src = capturedImageData;
        photoModal.classList.add('show');
        
        downloadBtn.disabled = false;
        showToast('拍照完成！');
    }
}

function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

function downloadPhoto() {
    if (!capturedImageData) return;
    
    const link = document.createElement('a');
    link.href = capturedImageData;
    link.download = `photo_${Date.now()}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showToast('照片已下载');
}

function closePhotoModal() {
    photoModal.classList.remove('show');
    if (isPreviewing) {
        previewVideo.style.display = 'block';
        photoCanvas.style.display = 'none';
    }
}

function retakePhoto() {
    closePhotoModal();
    if (!isPreviewing) {
        startPreview();
    }
}

connectBtn.addEventListener('click', async () => {
    if (cameraStatus.classList.contains('online')) {
        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
            mediaStream = null;
        }
        if (gpCamera) {
            try {
                await gpCamera.disconnect();
            } catch (e) {}
            gpCamera = null;
        }
        stopGphoto2LiveView();
        updateCameraStatus(false);
        updatePreviewStatus(false);
        previewVideo.style.display = 'none';
        showToast('已断开连接');
    } else {
        await connectCamera();
    }
});

previewBtn.addEventListener('click', () => {
    if (isPreviewing) {
        stopPreview();
    } else {
        startPreview();
    }
});

captureBtn.addEventListener('click', capturePhoto);
downloadBtn.addEventListener('click', downloadPhoto);

frameOptions.forEach(option => {
    option.addEventListener('click', () => {
        setFrame(option.dataset.frame);
    });
});

refreshCamerasBtn.addEventListener('click', async () => {
    if (!isEnumerating) {
        showToast('正在刷新摄像头列表...');
        await getAvailableCameras();
        showToast('摄像头列表已更新');
    }
});

closeModal.addEventListener('click', closePhotoModal);
savePhotoBtn.addEventListener('click', () => {
    downloadPhoto();
    closePhotoModal();
});
retakeBtn.addEventListener('click', retakePhoto);

window.addEventListener('click', (e) => {
    if (e.target === photoModal) {
        closePhotoModal();
    }
});

window.addEventListener('DOMContentLoaded', async () => {
    const browserSupport = isBrowserSupported();
    
    if (!browserSupport.supported) {
        showToast(`⚠️ ${browserSupport.browser} 浏览器不支持: ${browserSupport.reason}`);
        showToast('请使用 Google Chrome 浏览器以获得最佳体验');
    }
    
    await initWebGphoto2();
    await getAvailableCameras();
    
    if (Camera) {
        showToast('web-gphoto2 已加载，支持 PTP 相机');
    } else {
        showToast('使用普通摄像头模式');
    }
});

navigator.mediaDevices.addEventListener('devicechange', () => {
    if (!isEnumerating) {
        getAvailableCameras();
    }
});