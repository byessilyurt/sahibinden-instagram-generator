import { Composition } from 'remotion';
import { PostTemplate, PostProps } from '../src/components/PostTemplate';
import { StoryTemplate, StoryProps, STORY_FPS, storyDurationInFrames } from '../src/components/StoryTemplate';

const sampleStory: StoryProps = {
  baslik: 'Örnek Başlık',
  fiyat: '100,000 TL',
  konum: 'İstanbul',
  images: [],
  agentName: '',
  agentPhone: '',
  agentLogo: '',
  imageOrientations: [],
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* Instagram Post - 1080x1080 */}
      <Composition
        id="InstagramPost"
        component={PostTemplate}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1080}
        defaultProps={{
          baslik: 'Örnek Başlık',
          fiyat: '100,000 TL',
          konum: 'İstanbul',
          image1: '',
        } as PostProps}
      />

      {/* Instagram Story - 1080x1920, 3s per image + 2s ending screen */}
      <Composition
        id="InstagramStory"
        component={StoryTemplate}
        durationInFrames={storyDurationInFrames(6)}
        fps={STORY_FPS}
        width={1080}
        height={1920}
        defaultProps={sampleStory}
        calculateMetadata={({ props }) => ({
          durationInFrames: storyDurationInFrames(props.images.filter(Boolean).length),
        })}
      />
    </>
  );
};
