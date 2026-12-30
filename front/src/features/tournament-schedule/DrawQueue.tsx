'use client';

/* Кто тянет ✳ (31.12.2026, просьба владельца продукта: «аватары с именами каруселью, без обёртки») — фото и фамилия прямо на странице,
   выбранный — по центру и в кольце. Пара — стопкой, фамилии одна под другой. */

import { Button } from '@heroui/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Swiper as SwiperClass } from 'swiper';
import { FreeMode } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';

import type { GroupDraw } from '@/entities/tournament';
import { shortName } from '@/shared/lib/name';
import { SideAvatar } from '@/shared/ui/SideAvatar';

/** Людей в ряду — целое число от ширины: крайние имена не срезаются. */
const PER_VIEW = { 420: { slidesPerView: 4 }, 560: { slidesPerView: 5 }, 680: { slidesPerView: 6 }, 800: { slidesPerView: 7 }, 920: { slidesPerView: 8 }, 1100: { slidesPerView: 10 }, 1400: { slidesPerView: 12 } };
const perView = (s: SwiperClass) => Number(s.params.slidesPerView) || 1;

export function DrawQueue({ queue, current, disabled, onChoose }: { queue: GroupDraw['queue']; current: string; disabled: boolean; onChoose: (id: string) => void }) {
  const [swiper, setSwiper] = useState<SwiperClass | null>(null);
  const at = queue.findIndex((p) => p.id === current);
  useEffect(() => {
    if (swiper && !swiper.destroyed && at >= 0) swiper.slideTo(Math.max(0, at - Math.floor(perView(swiper) / 2)));
  }, [swiper, at, queue.length]);
  const page = (step: number) => swiper?.slideTo(Math.max(0, Math.min(queue.length - 1, swiper.activeIndex + step * perView(swiper))));
  const arrow = 'shrink-0 rounded-full max-md:hidden';
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Кто тянет" data-testid="draw-queue">
      <Button isIconOnly variant="ghost" className={arrow} aria-label="Раньше" onPress={() => page(-1)} data-testid="draw-queue-prev">
        <ChevronLeft size={20} />
      </Button>
      <Swiper
        modules={[FreeMode]}
        onSwiper={setSwiper}
        slidesPerView={3}
        breakpointsBase="container"
        breakpoints={PER_VIEW}
        centerInsufficientSlides
        freeMode={{ enabled: true, sticky: true }}
        className="w-full min-w-0 flex-1"
      >
        {queue.map((p) => {
          const on = p.id === current;
          return (
            <SwiperSlide key={p.id}>
              <button
                type="button"
                disabled={disabled}
                aria-pressed={on}
                title={p.name}
                onClick={() => onChoose(p.id)}
                data-testid="draw-queue-player"
                className="group flex w-full cursor-pointer flex-col items-center gap-2 px-1 py-2 text-center outline-none disabled:cursor-default"
              >
                <span className={'rounded-full p-0.5 ring-2 transition-shadow ' + (on ? 'ring-qtt-teal' : 'ring-transparent group-hover:ring-neutral-300 group-focus-visible:ring-qtt-peach')}>
                  <SideAvatar person={p} size="lg" />
                </span>
                <span className={'block w-full text-[13px] leading-tight ' + (on ? 'font-semibold text-qtt-teal' : 'font-medium text-neutral-700')}>
                  {shortName(p.name).split(' / ').map((line, i) => (
                    <span key={i} className="block truncate">{line}</span>
                  ))}
                </span>
              </button>
            </SwiperSlide>
          );
        })}
      </Swiper>
      <Button isIconOnly variant="ghost" className={arrow} aria-label="Позже" onPress={() => page(1)} data-testid="draw-queue-next">
        <ChevronRight size={20} />
      </Button>
    </div>
  );
}
