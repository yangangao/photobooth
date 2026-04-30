const cameraLamp = document.getElementById('camera-lamp');
const previewLamp = document.getElementById('preview-lamp');
const previewVideo = document.getElementById('preview-video');
const photoCanvas = document.getElementById('photo-canvas');
const frameOverlay = document.getElementById('frame-overlay');
const captureBtn = document.getElementById('capture-btn');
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
const settingsBtn = document.getElementById('settings-btn');
const settingsPanel = document.getElementById('settings-panel');
const closeSettingsBtn = document.getElementById('close-settings');
const settingsOverlay = document.getElementById('settings-overlay');
const previewContainer = document.querySelector('.preview-container');
const settingsTabs = document.querySelectorAll('.settings-tab');
const webcamSection = document.getElementById('webcam-section');
const ptpSection = document.getElementById('ptp-section');
const ptpStatus = document.getElementById('ptp-status');
const ptpStatusIndicator = ptpStatus.querySelector('.ptp-indicator');
const ptpStatusText = ptpStatus.querySelector('.ptp-text');
const initPtpBtn = document.getElementById('init-ptp-btn');
const ptpCameras = document.getElementById('ptp-cameras');
const ptpCameraList = document.getElementById('ptp-camera-list');

let currentFrame = 'none';
let isPreviewing = false;
let capturedImageData = null;
let mediaStream = null;
let photoContext = photoCanvas.getContext('2d');
let availableCameras = [];
let selectedCameraId = null;
let isEnumerating = false;
let isConnecting = false;
let cameraEngine = null;
let isPtpInitialized = false;
let isPtpConnecting = false;
let selectedPtpCamera = null;
let currentMode = 'webcam';

const KNOWN_INCOMPATIBLE_CAMERAS = [
    'gopro',
    'hero',
    'drone',
    'mass storage',
    'usb mass'
];

function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
}

function updateCameraStatus(isConnected) {
    const lampDot = cameraLamp.querySelector('.lamp-dot');
    if (isConnected) {
        lampDot.className = 'lamp-dot online';
        cameraLamp.dataset.tooltip = '摄像头已连接';
    } else {
        lampDot.className = 'lamp-dot offline';
        cameraLamp.dataset.tooltip = '摄像头未连接';
    }
}

function updatePreviewStatus(isActive) {
    const lampDot = previewLamp.querySelector('.lamp-dot');
    if (isActive) {
        lampDot.className = 'lamp-dot active';
        previewLamp.dataset.tooltip = '预览运行中';
        previewContainer.classList.remove('show-hint');
    } else {
        lampDot.className = 'lamp-dot';
        previewLamp.dataset.tooltip = '预览已停止';
        previewContainer.classList.add('show-hint');
    }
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

async function getAvailableCameras() {
    if (isEnumerating) {
        showToast('正在检测中，请稍候...');
        return;
    }
    
    isEnumerating = true;
    refreshCamerasBtn.disabled = true;
    refreshCamerasBtn.style.opacity = '0.5';
    
    cameraOptionsContainer.innerHTML = `
        <button class="camera-option loading">
            <span class="loading-spinner"></span>
            检测中...
        </button>
    `;
    
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        availableCameras = devices.filter(device => device.kind === 'videoinput');
        
        renderCameraOptions();
        return availableCameras;
    } catch (error) {
        console.error('Failed to enumerate devices:', error);
        cameraOptionsContainer.innerHTML = `
            <button class="camera-option disabled">
                ❌ 无法检测摄像头
            </button>
        `;
        showToast('无法获取摄像头列表');
        return [];
    } finally {
        isEnumerating = false;
        refreshCamerasBtn.disabled = false;
        refreshCamerasBtn.style.opacity = '1';
    }
}

function renderCameraOptions() {
    const refreshBtn = document.createElement('button');
    refreshBtn.className = 'refresh-btn';
    refreshBtn.id = 'refresh-cameras';
    refreshBtn.innerHTML = '<span>🔄</span>';
    refreshBtn.addEventListener('click', () => {
        if (!isEnumerating) {
            showToast('正在刷新摄像头列表...');
            getAvailableCameras();
        }
    });
    
    cameraOptionsContainer.innerHTML = '';
    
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
        btn.title = isCompatible ? `点击选择 ${cameraName}` : `${cameraName} - 不兼容`;
        
        btn.innerHTML = `
            <span>${isCompatible ? '📷' : '⚠️'}</span> 
            ${cameraName}
            ${!isCompatible ? '<span class="warning-badge">不兼容</span>' : ''}
        `;
        
        btn.addEventListener('click', () => {
            if (isCompatible) {
                selectCamera(camera.deviceId, cameraName);
            } else {
                showToast(`⚠️ ${cameraName} 不兼容Web摄像头协议`);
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

async function selectCamera(deviceId, cameraName) {
    if (isConnecting) {
        showToast('正在连接中...');
        return;
    }
    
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
        return;
    }
    
    isConnecting = true;
    showToast(`正在连接 ${cameraName}...`);
    
    try {
        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
            mediaStream = null;
        }
        
        const constraints = {
            video: {
                deviceId: { exact: deviceId },
                width: { ideal: 1280, max: 1920 },
                height: { ideal: 720, max: 1080 },
                facingMode: 'environment',
                resizeMode: 'crop-and-scale'
            },
            audio: false
        };
        
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        mediaStream = stream;
        previewVideo.srcObject = stream;
        
        previewVideo.style.display = 'block';
        photoCanvas.style.display = 'none';
        isPreviewing = true;
        
        updateCameraStatus(true);
        updatePreviewStatus(true);
        showToast(`✅ 已连接: ${cameraName}`);
        
        const track = mediaStream.getVideoTracks()[0];
        track.onended = () => {
            if (isPreviewing) {
                showToast('摄像头连接断开');
                stopPreview();
            }
        };
        
    } catch (error) {
        console.error('Failed to access camera:', error);
        if (error.name === 'NotAllowedError') {
            showToast('请在浏览器设置中允许摄像头权限');
        } else if (error.name === 'NotFoundError') {
            showToast('未找到指定的摄像头设备');
        } else if (error.name === 'NotReadableError') {
            showToast('摄像头被其他应用占用，请关闭其他应用后重试');
        } else {
            showToast(`无法连接摄像头: ${error.message}`);
        }
        updateCameraStatus(false);
        updatePreviewStatus(false);
    } finally {
        isConnecting = false;
    }
}

function stopPreview() {
    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
    }
    if (currentMode === 'ptp' && cameraEngine && selectedPtpCamera) {
        cameraEngine.releasePreviewStream(selectedPtpCamera);
    }
    previewVideo.style.display = 'none';
    isPreviewing = false;
    updatePreviewStatus(false);
    previewContainer.classList.add('show-hint');
}

function drawFrameOnCanvas(canvas, frameType) {
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    
    switch(frameType) {
        case 'classic':
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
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
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
            ctx.lineWidth = 20;
            ctx.strokeRect(10, 10, width - 20, height - 20);
            const gradient = ctx.createLinearGradient(0, 0, width, height);
            gradient.addColorStop(0, 'rgba(0, 0, 0, 0.15)');
            gradient.addColorStop(1, 'transparent');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, width, height);
            break;
            
        case 'vintage':
            ctx.strokeStyle = '#d4af37';
            ctx.lineWidth = 50;
            ctx.strokeRect(25, 25, width - 50, height - 50);
            ctx.fillStyle = 'rgba(139, 69, 19, 0.1)';
            ctx.fillRect(0, 0, width, height);
            break;
    }
}

async function capturePhoto() {
    if (!isPreviewing) return;

    showToast('📸 正在拍照...');

    if (currentMode === 'ptp' && cameraEngine && selectedPtpCamera) {
        try {
            const imageData = await cameraEngine.captureImage(selectedPtpCamera);
            photoCanvas.width = imageData.width;
            photoCanvas.height = imageData.height;
            photoContext.drawImage(imageData.source, 0, 0);
            if (currentFrame !== 'none') {
                drawFrameOnCanvas(photoCanvas, currentFrame);
            }
            capturedImageData = photoCanvas.toDataURL('image/jpeg', 0.9);
            capturedPhoto.src = capturedImageData;
            photoModal.classList.add('show');
            showToast('✅ 拍照完成！');
        } catch (error) {
            console.error('PTP capture failed:', error);
            showToast(`拍照失败: ${error.message}`);
        }
        return;
    }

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

    showToast('✅ 拍照完成！');
}

function downloadPhoto() {
    if (!capturedImageData) return;
    
    const link = document.createElement('a');
    link.href = capturedImageData;
    link.download = `photo_${Date.now()}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showToast('📥 照片已下载');
}

function closePhotoModal() {
    photoModal.classList.remove('show');
}

function retakePhoto() {
    closePhotoModal();
}

captureBtn.addEventListener('click', capturePhoto);

frameOptions.forEach(option => {
    option.addEventListener('click', () => {
        setFrame(option.dataset.frame);
    });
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

function openSettings() {
    settingsPanel.classList.add('open');
    settingsOverlay.classList.add('show');
}

function closeSettings() {
    settingsPanel.classList.remove('open');
    settingsOverlay.classList.remove('show');
}

function switchTab(tabName) {
    currentMode = tabName;
    settingsTabs.forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tab === tabName);
    });
    if (tabName === 'webcam') {
        webcamSection.classList.remove('hidden');
        ptpSection.classList.add('hidden');
    } else {
        webcamSection.classList.add('hidden');
        ptpSection.classList.remove('hidden');
    }
}

settingsTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        switchTab(tab.dataset.tab);
    });
});

async function initPtp() {
    if (isPtpConnecting) return;

    isPtpConnecting = true;
    initPtpBtn.disabled = true;
    initPtpBtn.innerHTML = '<span class="loading-spinner"></span> 初始化中...';
    ptpStatusIndicator.className = 'ptp-indicator loading';
    ptpStatusText.textContent = '正在初始化 PTP 服务...';

    try {
        if (!cameraEngine) {
            const { camera } = await import('web-gphoto2');
            cameraEngine = await camera.init();
        }

        isPtpInitialized = true;
        ptpStatusIndicator.className = 'ptp-indicator online';
        ptpStatusText.textContent = 'PTP 服务已就绪';
        initPtpBtn.innerHTML = '<span>🔄</span> 重新扫描相机';
        initPtpBtn.disabled = false;

        await detectPtpCameras();
    } catch (error) {
        console.error('PTP init failed:', error);
        ptpStatusIndicator.className = 'ptp-indicator offline';
        ptpStatusText.textContent = `初始化失败: ${error.message}`;
        initPtpBtn.innerHTML = '<span>🔌</span> 重试连接';
        initPtpBtn.disabled = false;
        showToast(`PTP 初始化失败: ${error.message}`);
    } finally {
        isPtpConnecting = false;
    }
}

async function detectPtpCameras() {
    if (!cameraEngine || !isPtpInitialized) return;

    ptpCameras.classList.remove('hidden');
    ptpCameraList.innerHTML = `
        <button class="camera-option loading">
            <span class="loading-spinner"></span>
            搜索相机...
        </button>
    `;

    try {
        const devices = await cameraEngine.getDevices();
        ptpCameraList.innerHTML = '';

        if (!devices || devices.length === 0) {
            ptpCameraList.innerHTML = `
                <button class="camera-option disabled">
                    未检测到 PTP 相机
                </button>
            `;
            return;
        }

        devices.forEach((device, index) => {
            const btn = document.createElement('button');
            btn.className = `camera-option ${selectedPtpCamera === device ? 'active' : ''}`;
            btn.dataset.device = device;
            btn.innerHTML = `<span>📷</span> ${device || `相机 ${index + 1}`}`;
            btn.addEventListener('click', () => selectPtpCamera(device, btn));
            ptpCameraList.appendChild(btn);
        });
    } catch (error) {
        console.error('Failed to detect PTP cameras:', error);
        ptpCameraList.innerHTML = `
            <button class="camera-option disabled">
                检测失败
            </button>
        `;
    }
}

async function selectPtpCamera(device, btnElement) {
    if (isConnecting) {
        showToast('正在连接中...');
        return;
    }

    document.querySelectorAll('#ptp-camera-list .camera-option').forEach(btn => {
        btn.classList.remove('active');
    });
    btnElement.classList.add('active');
    selectedPtpCamera = device;

    isConnecting = true;
    showToast(`正在连接 ${device}...`);

    try {
        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
            mediaStream = null;
        }

        const camera = await cameraEngine.getCamera(device);
        const stream = await cameraEngine.getPreviewStream(device);

        if (stream) {
            previewVideo.srcObject = stream;
            previewVideo.style.display = 'block';
            photoCanvas.style.display = 'none';
            isPreviewing = true;
            updateCameraStatus(true);
            updatePreviewStatus(true);
            previewContainer.classList.remove('show-hint');
            showToast(`✅ 已连接: ${device}`);
            closeSettings();
        }
    } catch (error) {
        console.error('Failed to connect to PTP camera:', error);
        showToast(`连接失败: ${error.message}`);
        updateCameraStatus(false);
        updatePreviewStatus(false);
    } finally {
        isConnecting = false;
    }
}

initPtpBtn.addEventListener('click', initPtp);

settingsBtn.addEventListener('click', openSettings);
closeSettingsBtn.addEventListener('click', closeSettings);

window.addEventListener('click', (e) => {
    if (settingsPanel.classList.contains('open') &&
        !settingsPanel.contains(e.target) &&
        !settingsBtn.contains(e.target)) {
        closeSettings();
    }
});

window.addEventListener('DOMContentLoaded', async () => {
    previewContainer.classList.add('show-hint');
    await getAvailableCameras();
});

navigator.mediaDevices.addEventListener('devicechange', () => {
    if (!isEnumerating) {
        getAvailableCameras();
    }
});