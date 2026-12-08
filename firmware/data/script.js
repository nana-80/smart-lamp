
let deviceInfo = {};

// Load device info on page load
window.onload = async function() {
    try {
        const response = await fetch('/api/device/info');
        if (response.ok) {
            deviceInfo = await response.json();
            console.log('Device info:', deviceInfo); // Debug
            
            // Backend returns "id", not "deviceId"
            const deviceId = deviceInfo.id || deviceInfo.deviceId || deviceInfo.mac || 'Unknown';
            document.getElementById('device-id').textContent = `Device ID: ${deviceId}`;
            
            // Also update form state based on AP mode
            if (deviceInfo.apMode) {
                console.log('Device in AP mode');
            }
        }
    } catch (error) {
        console.error('Failed to load device info:', error);
        document.getElementById('device-id').textContent = 'Device ID: Error loading';
    }
};
function togglePassword(fieldId) {
    const field = document.getElementById(fieldId);
    const button = field.nextElementSibling;
    
    if (field.type === 'password') {
        field.type = 'text';
        button.textContent = 'Hide';
    } else {
        field.type = 'password';
        button.textContent = 'Show';
    }
}

async function saveCredentials() {
    const ssid = document.getElementById('ssid').value.trim();
    const password = document.getElementById('password').value;
    const resetPassword = document.getElementById('resetPassword').value;
    
    if (!ssid || !password || !resetPassword) {
        showMessage('step1', 'Please fill in all fields', 'error');
        return;
    }
    
    const btn = document.getElementById('saveBtn');
    const btnText = document.getElementById('btnText');
    const btnSpinner = document.getElementById('btnSpinner');
    
    btn.disabled = true;
    btnText.textContent = 'Saving...';
    btnSpinner.classList.remove('hidden');
    
    try {
        const response = await fetch('/api/wifi/setup', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                ssid: ssid,
                password: password,
                resetPassword: resetPassword
            })
        });
        
        const data = await response.json();
        
        if (response.ok && data.success) {
            showMessage('step1', '✓ Credentials saved! Connecting to WiFi...', 'success');
            
            // Switch to reset step after 2 seconds
            setTimeout(() => {
                document.getElementById('step1').classList.remove('active');
                document.getElementById('step2').classList.add('active');
            }, 2000);
            
            // Check WiFi connection status periodically
            checkWiFiStatus();
        } else {
            showMessage('step1', data.message || 'Failed to save credentials', 'error');
        }
    } catch (error) {
        console.error('Save error:', error);
        showMessage('step1', 'Network error. Please try again.', 'error');
    } finally {
        btn.disabled = false;
        btnText.textContent = 'Save & Connect';
        btnSpinner.classList.add('hidden');
    }
}

async function resetDevice() {
    const resetPassword = document.getElementById('resetPasswordConfirm').value;
    
    if (!resetPassword) {
        showMessage('step2', 'Please enter reset password', 'error');
        return;
    }
    
    const btn = document.getElementById('resetBtn');
    const btnText = document.getElementById('resetBtnText');
    const btnSpinner = document.getElementById('resetBtnSpinner');
    
    btn.disabled = true;
    btnText.textContent = 'Resetting...';
    btnSpinner.classList.remove('hidden');
    
    try {
        const response = await fetch('/api/device/reset', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                password: resetPassword
            })
        });
        
        const data = await response.json();
        
        if (response.ok && data.success) {
            showMessage('step2', '✓ Device reset successfully! Rebooting...', 'success');
            
            // Device will reboot automatically
            setTimeout(() => {
                location.reload();
            }, 3000);
        } else {
            showMessage('step2', data.message || 'Invalid reset password', 'error');
        }
    } catch (error) {
        console.error('Reset error:', error);
        showMessage('step2', 'Network error. Please try again.', 'error');
    } finally {
        btn.disabled = false;
        btnText.textContent = 'Reset to Factory Settings';
        btnSpinner.classList.add('hidden');
    }
}

async function checkWiFiStatus() {
    try {
        const response = await fetch('/api/wifi/status');
        if (response.ok) {
            const data = await response.json();
            
            if (data.status === 'connected') {
                showMessage('step1', `✓ Connected to ${data.ssid}! IP: ${data.ip}`, 'success');
                
                // Show success for 5 seconds, then redirect to device info
                setTimeout(() => {
                    window.location.href = '/api/device/info';
                }, 5000);
            } else if (data.status === 'connecting') {
                // Continue checking
                setTimeout(checkWiFiStatus, 2000);
            }
        }
    } catch (error) {
        // Silently retry
        setTimeout(checkWiFiStatus, 2000);
    }
}

function showMessage(step, text, type) {
    const messageDiv = document.getElementById(`message${step.slice(-1)}`);
    messageDiv.textContent = text;
    messageDiv.className = `message ${type}`;
    messageDiv.style.display = 'block';
    
    // Auto-hide error messages after 5 seconds
    if (type === 'error') {
        setTimeout(() => {
            messageDiv.style.display = 'none';
        }, 5000);
    }
}
