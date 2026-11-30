import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { TroubleshootingGuide } from '@jeollo/shared';
import { Card } from './ui';
import { t } from '../theme';

/** 연동 문제 해결 안내 (원인·필요 권한·단계·제조사별 경로·대체 방법) */
export function GuideView({
  guide,
  defaultOpen,
  status,
  actions,
}: {
  guide: TroubleshootingGuide;
  defaultOpen?: boolean;
  status?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const H = ({ children }: { children: string }) => (
    <Text style={{ fontSize: 12, fontWeight: '800', color: t.sub, marginTop: 8 }}>{children}</Text>
  );
  const Li = ({ children }: { children: string }) => (
    <Text style={{ fontSize: 14, color: t.text, lineHeight: 20 }}>• {children}</Text>
  );
  return (
    <Card>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Text style={{ fontSize: 15, fontWeight: '800', color: t.text }}>
          {guide.title} {open ? '▲' : '▼'}
        </Text>
        <Text style={{ fontSize: 13, color: t.sub, marginTop: 2 }}>{guide.summary}</Text>
      </Pressable>
      {open && (
        <View>
          {status && (
            <>
              <H>현재 상태</H>
              {status}
            </>
          )}
          <H>발생 원인</H>
          {guide.causes.map((c) => (
            <Li key={c}>{c}</Li>
          ))}
          {guide.requiredPermissions.length > 0 && (
            <>
              <H>필요한 권한</H>
              {guide.requiredPermissions.map((c) => (
                <Li key={c}>{c}</Li>
              ))}
            </>
          )}
          <H>해결 방법</H>
          {guide.steps.map((c, i) => (
            <Text key={c} style={{ fontSize: 14, color: t.text, lineHeight: 21 }}>
              {i + 1}. {c}
            </Text>
          ))}
          {guide.variants && (
            <>
              <H>기기별 설정 경로 (OS 버전에 따라 다를 수 있음)</H>
              {guide.variants.map((v) => (
                <View
                  key={v.label}
                  style={{
                    backgroundColor: '#F7F8FA',
                    borderRadius: 12,
                    padding: 10,
                    marginTop: 6,
                  }}
                >
                  <Text style={{ fontWeight: '800', fontSize: 13 }}>{v.label}</Text>
                  {v.steps.map((x) => (
                    <Text key={x} style={{ fontSize: 13, color: '#4E5968', lineHeight: 19 }}>
                      {x}
                    </Text>
                  ))}
                </View>
              ))}
            </>
          )}
          {guide.alternatives && (
            <>
              <H>다른 방법</H>
              {guide.alternatives.map((c) => (
                <Li key={c}>{c}</Li>
              ))}
            </>
          )}
          {actions && <View style={{ gap: 8, marginTop: 12 }}>{actions}</View>}
        </View>
      )}
    </Card>
  );
}
