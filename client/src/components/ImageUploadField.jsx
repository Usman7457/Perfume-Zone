import { useState, useRef } from 'react';
import { uploadImageToServer } from '../api.js';

export default function ImageUploadField({
  label = 'Upload Image',
  value = '',
  onChange,
  placeholder = 'No image selected',
  helpText = 'Select an image from your device (JPG, PNG, WebP)',
  previewHeight = 150,
  showUrlFallback = true
}) {
  const [loading, setLoading] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      setLoading(true);
      const uploadedUrl = await uploadImageToServer(file);
      if (onChange) onChange(uploadedUrl);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to upload image file.');
    } finally {
      setLoading(false);
      // Reset input so same file can be re-selected if needed
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const clearImage = () => {
    if (onChange) onChange('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="image-uploader-component">
      {label && <label className="image-uploader-label">{label}</label>}

      <div className="image-uploader-body">
        {/* Preview Thumbnail Box */}
        <div
          className="image-uploader-preview"
          style={{ height: previewHeight }}
        >
          {value ? (
            <>
              <img
                src={value}
                alt="Selected preview"
                className="image-uploader-img"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <button
                type="button"
                className="image-clear-btn"
                title="Remove image"
                onClick={clearImage}
              >
                ✕ Remove
              </button>
            </>
          ) : (
            <div className="image-uploader-empty">
              <span className="empty-icon">🖼️</span>
              <span className="empty-text">{placeholder}</span>
            </div>
          )}

          {loading && (
            <div className="image-uploader-spinner">
              <span>Uploading image...</span>
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div className="image-uploader-controls">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png, image/jpeg, image/webp, image/gif"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />

          <button
            type="button"
            className="image-choose-file-btn"
            disabled={loading}
            onClick={() => fileInputRef.current?.click()}
          >
            📁 {value ? 'Replace Image from Device' : 'Choose File from Device'}
          </button>

          {helpText && <span className="image-uploader-tip muted small">{helpText}</span>}
          {errorMsg && <span className="image-uploader-tip" style={{ color: '#ef4444', fontWeight: 600 }}>⚠️ {errorMsg}</span>}

          {showUrlFallback && (
            <div className="image-url-toggle-wrap">
              <button
                type="button"
                className="link-inline-btn small"
                onClick={() => setShowUrlInput(!showUrlInput)}
              >
                {showUrlInput ? 'Hide Image Path / URL field' : 'View / Edit Image URL ▾'}
              </button>

              {showUrlInput && (
                <input
                  type="text"
                  className="image-url-input"
                  placeholder="/images/perfume.jpg or https://..."
                  value={value && !value.startsWith('data:') ? value : ''}
                  onChange={(e) => onChange && onChange(e.target.value)}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
