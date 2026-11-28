import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  Linking,
  StyleSheet,
  Platform
} from 'react-native';
import { Square, CheckSquare } from 'lucide-react-native';
import { parseDocumentBlocks, parseInlineSpans } from '../utils/noteParser';
import { resolvePhotoUrl } from '../utils/constants';

export const NotePreviewRenderer = ({
  content = '',
  colors,
  onToggleChecklist
}) => {
  if (!content || !content.trim()) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={[styles.emptyText, { color: colors.muted }]}>
          Empty note. Tap Edit to start writing.
        </Text>
      </View>
    );
  }

  const blocks = parseDocumentBlocks(content);

  const renderInline = (textStr) => {
    const spans = parseInlineSpans(textStr);
    return spans.map((sp, idx) => {
      switch (sp.type) {
        case 'bold':
          return (
            <Text key={idx} style={[styles.bold, { color: colors.ink }]}>
              {sp.value}
            </Text>
          );
        case 'italic':
          return (
            <Text key={idx} style={[styles.italic, { color: colors.ink }]}>
              {sp.value}
            </Text>
          );
        case 'underline':
          return (
            <Text key={idx} style={[styles.underline, { color: colors.ink }]}>
              {sp.value}
            </Text>
          );
        case 'strike':
          return (
            <Text key={idx} style={[styles.strike, { color: colors.muted }]}>
              {sp.value}
            </Text>
          );
        case 'code':
          return (
            <Text
              key={idx}
              style={[
                styles.inlineCode,
                { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }
              ]}
            >
              {sp.value}
            </Text>
          );
        case 'link':
          return (
            <Text
              key={idx}
              style={[styles.link, { color: colors.accent }]}
              onPress={() => {
                if (sp.url) {
                  const target = sp.url.startsWith('http') ? sp.url : `https://${sp.url}`;
                  Linking.openURL(target).catch(() => {});
                }
              }}
            >
              {sp.label}
            </Text>
          );
        case 'color':
          return (
            <Text key={idx} style={{ color: sp.color }}>
              {sp.value}
            </Text>
          );
        case 'highlight':
          return (
            <Text key={idx} style={{ backgroundColor: sp.bg, paddingHorizontal: 3, borderRadius: 2 }}>
              {sp.value}
            </Text>
          );
        default:
          return (
            <Text key={idx} style={{ color: colors.ink }}>
              {sp.value}
            </Text>
          );
      }
    });
  };

  return (
    <View style={styles.container}>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'h1':
            return (
              <Text key={idx} style={[styles.h1, { color: colors.ink }]}>
                {renderInline(block.text)}
              </Text>
            );
          case 'h2':
            return (
              <Text key={idx} style={[styles.h2, { color: colors.ink }]}>
                {renderInline(block.text)}
              </Text>
            );
          case 'h3':
            return (
              <Text key={idx} style={[styles.h3, { color: colors.ink }]}>
                {renderInline(block.text)}
              </Text>
            );
          case 'quote':
            return (
              <View
                key={idx}
                style={[
                  styles.quoteBox,
                  { borderLeftColor: colors.accent, backgroundColor: `${colors.accent}10` }
                ]}
              >
                <Text style={[styles.quoteText, { color: colors.ink }]}>
                  {renderInline(block.text)}
                </Text>
              </View>
            );
          case 'checklist':
            return (
              <TouchableOpacity
                key={idx}
                style={styles.checklistRow}
                onPress={() => onToggleChecklist && onToggleChecklist(block.lineIndex)}
                activeOpacity={0.7}
              >
                {block.checked ? (
                  <CheckSquare size={19} color={colors.accent} style={styles.checkIcon} />
                ) : (
                  <Square size={19} color={colors.muted} style={styles.checkIcon} />
                )}
                <Text
                  style={[
                    styles.checkText,
                    block.checked
                      ? [styles.strike, { color: colors.muted }]
                      : { color: colors.ink }
                  ]}
                >
                  {renderInline(block.text)}
                </Text>
              </TouchableOpacity>
            );
          case 'bullet':
            return (
              <View key={idx} style={styles.listRow}>
                <Text style={[styles.bulletDot, { color: colors.accent }]}>•</Text>
                <Text style={[styles.listText, { color: colors.ink }]}>
                  {renderInline(block.text)}
                </Text>
              </View>
            );
          case 'numbered':
            return (
              <View key={idx} style={styles.listRow}>
                <Text style={[styles.numLabel, { color: colors.accent }]}>
                  {block.num}.
                </Text>
                <Text style={[styles.listText, { color: colors.ink }]}>
                  {renderInline(block.text)}
                </Text>
              </View>
            );
          case 'code':
            return (
              <View
                key={idx}
                style={[
                  styles.codeBlock,
                  { backgroundColor: colors.soft, borderColor: colors.line }
                ]}
              >
                <Text
                  style={[styles.codeText, { color: colors.ink }]}
                  selectable
                >
                  {block.content}
                </Text>
              </View>
            );
          case 'hr':
            return (
              <View
                key={idx}
                style={[styles.hr, { backgroundColor: colors.line }]}
              />
            );
          case 'image':
            return (
              <View key={idx} style={styles.imageWrap}>
                <Image
                  source={{ uri: resolvePhotoUrl(block.url) }}
                  style={[styles.image, { borderColor: colors.line }]}
                  resizeMode="cover"
                />
                {block.alt ? (
                  <Text style={[styles.imageCaption, { color: colors.muted }]}>
                    {block.alt}
                  </Text>
                ) : null}
              </View>
            );
          case 'empty':
            return <View key={idx} style={styles.emptySpacer} />;
          case 'paragraph':
          default:
            return (
              <Text key={idx} style={[styles.paragraph, { color: colors.ink }]}>
                {renderInline(block.text)}
              </Text>
            );
        }
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 8,
    paddingHorizontal: 4
  },
  emptyContainer: {
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center'
  },
  emptyText: {
    fontSize: 15,
    fontStyle: 'italic'
  },
  h1: {
    fontSize: 24,
    fontWeight: '800',
    marginTop: 14,
    marginBottom: 6,
    lineHeight: 30
  },
  h2: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 4,
    lineHeight: 26
  },
  h3: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 4,
    lineHeight: 22
  },
  paragraph: {
    fontSize: 15,
    lineHeight: 23,
    marginVertical: 3
  },
  quoteBox: {
    borderLeftWidth: 3.5,
    paddingLeft: 12,
    paddingVertical: 6,
    marginVertical: 8,
    borderRadius: 4
  },
  quoteText: {
    fontSize: 15,
    lineHeight: 22,
    fontStyle: 'italic'
  },
  checklistRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginVertical: 4,
    paddingVertical: 2
  },
  checkIcon: {
    marginTop: 2,
    marginRight: 9
  },
  checkText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginVertical: 3
  },
  bulletDot: {
    fontSize: 18,
    lineHeight: 22,
    width: 18,
    fontWeight: '800',
    textAlign: 'center'
  },
  numLabel: {
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '700',
    minWidth: 22,
    marginRight: 4
  },
  listText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22
  },
  codeBlock: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginVertical: 8
  },
  codeText: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 13,
    lineHeight: 18
  },
  hr: {
    height: 1,
    marginVertical: 14
  },
  imageWrap: {
    marginVertical: 10,
    alignItems: 'center'
  },
  image: {
    width: '100%',
    height: 220,
    borderRadius: 8,
    borderWidth: 1
  },
  imageCaption: {
    fontSize: 12,
    marginTop: 4,
    fontStyle: 'italic'
  },
  emptySpacer: {
    height: 8
  },
  bold: {
    fontWeight: '700'
  },
  italic: {
    fontStyle: 'italic'
  },
  underline: {
    textDecorationLine: 'underline'
  },
  strike: {
    textDecorationLine: 'line-through'
  },
  inlineCode: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 13,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 0.5
  },
  link: {
    fontWeight: '600',
    textDecorationLine: 'underline'
  }
});
