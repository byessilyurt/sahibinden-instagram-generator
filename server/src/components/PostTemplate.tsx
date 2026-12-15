import React from 'react';
import { AbsoluteFill, Img } from 'remotion';
import { assetSrc } from './assetSrc';

export type PostProps = {
  baslik: string;
  fiyat: string;
  konum: string;
  image1: string; // staticFile() path or URL
  agentName?: string;
  agentLogo?: string;
};

export const PostTemplate: React.FC<PostProps> = ({ baslik, fiyat, konum, image1, agentName, agentLogo }) => {
  return (
    <AbsoluteFill style={{ backgroundColor: 'white', fontFamily: 'sans-serif' }}>

      {/* Background image */}
      <AbsoluteFill>
        <Img src={assetSrc(image1)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </AbsoluteFill>

      {/* Gradient so the text stays readable */}
      <AbsoluteFill style={{
        background: 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0) 50%)'
      }} />

      {/* Text */}
      <AbsoluteFill style={{
        justifyContent: 'flex-end',
        padding: 60,
        paddingBottom: 100
      }}>
        <div style={{
          backgroundColor: '#eab308',
          color: 'black',
          padding: '10px 30px',
          borderRadius: 15,
          fontSize: 60,
          fontWeight: 'bold',
          width: 'fit-content',
          marginBottom: 20,
          boxShadow: '0 10px 20px rgba(0,0,0,0.3)'
        }}>
          {fiyat}
        </div>

        <div style={{
          color: 'white',
          fontSize: 40,
          fontWeight: 800,
          lineHeight: 1.2,
          marginBottom: 10,
          textShadow: '2px 2px 4px black',
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}>
          {baslik.toLocaleUpperCase('tr-TR')}
        </div>

        {konum && (
          <div style={{
            color: '#d1d5db',
            fontSize: 30,
            display: 'flex',
            alignItems: 'center',
            gap: 10
          }}>
            📍 {konum}
          </div>
        )}
      </AbsoluteFill>

      {/* Agent branding, top right */}
      {(agentLogo || agentName) && (
        <div style={{
          position: 'absolute',
          top: 40,
          right: 40,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          background: 'white',
          padding: agentLogo ? '8px 20px 8px 8px' : '10px 20px',
          borderRadius: 40,
          fontSize: 26,
          fontWeight: 'bold',
          color: '#111',
          maxWidth: 520,
          boxShadow: '0 6px 16px rgba(0,0,0,0.25)'
        }}>
          {agentLogo && (
            <Img src={assetSrc(agentLogo)} style={{ width: 60, height: 60, borderRadius: 30, objectFit: 'cover' }} />
          )}
          {agentName && (
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{agentName}</span>
          )}
        </div>
      )}

    </AbsoluteFill>
  );
};
