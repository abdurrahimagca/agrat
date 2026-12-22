<!-- The logo: always the whole drawing, never cropped or simplified. The favicon has the same one with a thicker line. -->
<script lang="ts">
  let { small = false }: { small?: boolean } = $props()

  const drawing =
    'M440 850C400 825 375 795 325 748C290 715 235 690 205 696C185 702 186 745 192 775C205 850 255 905 320 930C360 942 395 945 407 930C420 912 432 890 440 868' +
    'M440 868C420 915 378 990 377 1100C376 1200 400 1290 452 1293C500 1290 516 1190 515 1110C514 1020 490 965 447 909' +
    'M447 909C480 965 520 1015 590 1055C625 1072 672 1075 683 1055C700 1010 690 930 635 898C590 876 530 874 474 883' +
    'M474 883C520 850 560 795 595 735C612 705 612 655 570 650C530 648 480 690 464 740C452 780 450 820 448 865' +
    'M446 860C443 760 447 670 448 590C446 530 437 478 408 463C388 458 384 490 385 520C387 545 395 555 402 553C412 548 418 510 417 480' +
    'M407 815C412 800 408 775 402 740C392 680 388 630 375 600C362 570 345 564 312 573C295 590 293 635 305 660C315 680 327 680 333 660C340 625 330 590 315 575'
</script>

<svg class={{ small }} viewBox="158 436 564 884" aria-hidden="true"><path d={drawing} /></svg>

<style>
  svg {
    flex: none;
    height: var(--logo);
    overflow: visible;
    fill: none;
    stroke: var(--brand);
    stroke-width: 20;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .small {
    height: var(--logo-small);
    stroke-width: 22;
  }
</style>
